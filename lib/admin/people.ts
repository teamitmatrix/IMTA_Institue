import "server-only";
import type { Database } from "@/types/database";
import type { ApplicationStatus } from "@/types/enrollment";
import { readEnrollmentSettings } from "@/lib/data/enrollment-settings";
import { createAdminClient } from "@/lib/supabase/admin";
import { check, QUEUE, readAll, readProgramRows, safeSearch, type Application, type ProgramRow } from "@/lib/admin/queries";
import { summarize, type TeacherLoad } from "@/lib/admin/dashboard-summary";

export type Teacher = Database["public"]["Tables"]["teachers"]["Row"];

const UUID = /^[0-9a-f-]{36}$/;
const UNPAID: ApplicationStatus[] = ["submitted", "payment_submitted", "needs_review", "info_requested"];

// ── Teachers ────────────────────────────────────────────────────────────────

/** Assignments of students who are still enrolled (a refunded student frees the place). */
async function readLiveAssignments() {
  const admin = createAdminClient();
  const [assignments, confirmed] = await Promise.all([
    readAll((from, to) => admin.from("teacher_assignments").select("*").order("application_id").range(from, to), "assignments"),
    readAll((from, to) => admin.from("applications").select("id").eq("status", "confirmed").order("id").range(from, to), "enrolled students"),
  ]);
  const enrolled = new Set(confirmed.map((row) => row.id));
  return assignments.filter((a) => enrolled.has(a.application_id));
}

/** Every teacher (active first), the programs they teach and how many enrolled students they have. */
export async function readTeachers(): Promise<(Teacher & TeacherLoad)[]> {
  const admin = createAdminClient();
  const [teachers, links, assigned] = await Promise.all([
    admin.from("teachers").select("*").order("is_active", { ascending: false }).order("full_name"),
    admin.from("teacher_programs").select("*"),
    readLiveAssignments(),
  ]);
  const programs = new Map<string, string[]>();
  for (const link of check(links, "teacher programs")) programs.set(link.teacher_id, [...(programs.get(link.teacher_id) ?? []), link.program_id]);
  const students = new Map<string, number>();
  for (const row of assigned) students.set(row.teacher_id, (students.get(row.teacher_id) ?? 0) + 1);
  return check(teachers, "teachers").map((t) => ({ ...t, programIds: programs.get(t.id) ?? [], students: students.get(t.id) ?? 0 }));
}

// ── Enrolled students ───────────────────────────────────────────────────────

export interface StudentFilters {
  program?: string;
  /** A teacher's id, or "none" for students without a teacher. */
  teacher?: string;
  search?: string;
}

export function parseStudentFilters(params: Record<string, string | string[] | undefined>): StudentFilters {
  const one = (key: string) => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value)?.trim().slice(0, 100) || undefined;
  };
  const program = one("program");
  const teacher = one("teacher");
  return {
    program: program && UUID.test(program) ? program : undefined,
    teacher: teacher === "none" || (teacher && UUID.test(teacher)) ? teacher : undefined,
    search: one("search"),
  };
}

export interface Student {
  application: Application;
  teacherId: string | null;
  assignedAt: string | null;
}

/** Enrolled (confirmed) students, newest first, with their teacher. */
export async function readStudents(filters: StudentFilters): Promise<Student[]> {
  const admin = createAdminClient();
  const assignments = check(await admin.from("teacher_assignments").select("*"), "assignments");
  const byApplication = new Map(assignments.map((a) => [a.application_id, a]));

  const rows = await readAll((from, to) => {
    let query = admin.from("applications").select("*").eq("status", "confirmed");
    if (filters.program) query = query.eq("program_id", filters.program);
    const search = filters.search ? safeSearch(filters.search) : "";
    if (search) {
      const pattern = `"%${search.replaceAll("_", "\\_")}%"`;
      query = query.or(["full_name", "email", "whatsapp_e164", "public_ref"].map((column) => `${column}.ilike.${pattern}`).join(","));
    }
    return query.order("confirmed_at", { ascending: false, nullsFirst: false }).order("id").range(from, to);
  }, "students");

  return rows
    .map((application) => {
      const assignment = byApplication.get(application.id);
      return { application, teacherId: assignment?.teacher_id ?? null, assignedAt: assignment?.assigned_at ?? null };
    })
    .filter((s) => !filters.teacher || (filters.teacher === "none" ? s.teacherId === null : s.teacherId === filters.teacher));
}

// ── Dashboard ───────────────────────────────────────────────────────────────

export interface PendingFee {
  application: Application;
  /** When an unpaid application expires; null while a payment is in review. */
  expiresAt: string | null;
}

export async function readDashboard() {
  const admin = createAdminClient();
  const [programs, applications, settings, teachers, recent, unpaid, assigned, latest, sessions, leads] = await Promise.all([
    readProgramRows(),
    readAll(
      (from, to) => admin.from("applications").select("id, program_id, status, is_scholarship, price_amount, price_currency").order("id").range(from, to),
      "applications",
    ),
    readEnrollmentSettings(),
    readTeachers(),
    admin.from("applications").select("*").eq("status", "confirmed").gt("price_amount", 0).order("confirmed_at", { ascending: false, nullsFirst: false }).limit(10),
    admin.from("applications").select("*").in("status", UNPAID).order("created_at").limit(50),
    readLiveAssignments(),
    // The newest enrolled students, with or without a teacher.
    admin.from("applications").select("*").eq("status", "confirmed").order("confirmed_at", { ascending: false, nullsFirst: false }).limit(8),
    admin.from("sessions").select("*").gte("starts_at", new Date().toISOString()).order("starts_at").limit(4),
    admin.from("corporate_inquiries").select("id", { count: "exact", head: true }).gte("created_at", new Date(Date.now() - 30 * 86_400_000).toISOString()),
  ]);
  const summary = summarize(applications, programs);
  const teacherOf = new Map(assigned.map((a) => [a.application_id, a.teacher_id]));
  const teacherName = new Map(teachers.map((t) => [t.id, t.full_name]));

  const expiryMs = settings.paymentExpiryHours * 3_600_000;
  const pendingFees: PendingFee[] = check(unpaid, "unpaid applications").map((application) => ({
    application,
    expiresAt: application.status === "submitted" && application.submitted_at ? new Date(Date.parse(application.submitted_at) + expiryMs).toISOString() : null,
  }));

  const active = teachers.filter((t) => t.is_active);
  return {
    ...summary,
    programNames: new Map(programs.map((p: ProgramRow) => [p.id, `${p.name} (cohort ${p.cohort})`])),
    recentPayments: check(recent, "recent payments"),
    pendingFees,
    totalApplications: applications.length,
    latestStudents: check(latest, "latest students").map((application) => {
      const teacherId = teacherOf.get(application.id);
      return { application, teacher: teacherId ? (teacherName.get(teacherId) ?? null) : null };
    }),
    workload: active,
    upcomingSessions: check(sessions, "sessions"),
    newLeads: leads.count ?? 0,
    teachers: {
      active: active.length,
      available: active.filter((t) => t.is_available && (t.max_students === null || t.students < t.max_students)).length,
      unassigned: summary.counts.enrolled - assigned.length,
    },
  };
}

/** Badges in the sidebar. A failure shows no badge rather than breaking the page. */
export async function readNavCounts(): Promise<{ queue: number; unsent: number; unassigned: number }> {
  try {
    const admin = createAdminClient();
    const [queue, unsent, enrolled, assigned] = await Promise.all([
      admin.from("applications").select("id", { count: "exact", head: true }).in("status", QUEUE),
      admin.from("messages").select("id", { count: "exact", head: true }).in("status", ["queued", "failed"]),
      admin.from("applications").select("id", { count: "exact", head: true }).eq("status", "confirmed"),
      readLiveAssignments(),
    ]);
    return { queue: queue.count ?? 0, unsent: unsent.count ?? 0, unassigned: Math.max(0, (enrolled.count ?? 0) - assigned.length) };
  } catch (error) {
    console.error("[admin] sidebar counts failed:", error instanceof Error ? error.message : error);
    return { queue: 0, unsent: 0, unassigned: 0 };
  }
}
