"use server";

import { refresh } from "next/cache";
import { getStaff, type Staff, type StaffRole } from "@/lib/admin/auth";
import { pickTeacher } from "@/lib/admin/dashboard-summary";
import { readStudents, readTeachers } from "@/lib/admin/people";
import { logStaffAction } from "@/lib/admin/review";
import { firstIssue, teacherForm } from "@/lib/admin/settings-schema";
import { createAdminClient } from "@/lib/supabase/admin";
import type { FormState } from "@/lib/actions/admin-settings";

const UUID = /^[0-9a-f-]{36}$/;
const id = (form: FormData, key: string) => {
  const value = String(form.get(key) ?? "");
  return UUID.test(value) ? value : null;
};

type DbError = { code?: string; message: string } | null;

/** Database rules (see the teachers migration) as sentences for the form. */
function refusal(error: DbError): string | null {
  if (error?.code === "IM007") return "This teacher is full. Raise their limit or choose another teacher.";
  if (error?.code === "IM006") return error.message.includes("archived") ? "This teacher is archived." : error.message.includes("program") ? "This teacher doesn't teach that program. Add the program on the Teachers page first." : "Only enrolled students can get a teacher.";
  if (error?.code === "23505") return "A teacher with that email already exists.";
  return null;
}

/** Checks the role, runs, logs who did it and refreshes the page. Never throws. */
async function run(role: StaffRole, action: string, work: (staff: Staff) => Promise<{ detail: string; message?: string; applicationId?: string } | { refuse: string }>): Promise<FormState> {
  const staff = await getStaff();
  if (!staff || (role === "admin" && staff.role !== "admin")) return { ok: false, message: role === "admin" ? "Only an Admin can change teachers. Please sign in again." : "Please sign in again." };
  try {
    const outcome = await work(staff);
    if ("refuse" in outcome) return { ok: false, message: outcome.refuse };
    await logStaffAction(staff.email, action, outcome.detail, outcome.applicationId ?? null);
    refresh();
    return { ok: true, message: outcome.message ?? "Saved." };
  } catch (error) {
    const known = refusal(error as DbError);
    if (known) return { ok: false, message: known };
    console.error(`[admin] ${action} failed:`, error instanceof Error ? error.message : error);
    return { ok: false, message: "That couldn't be saved. Please try again." };
  }
}

function fail(error: DbError): never {
  throw error ?? new Error("unknown error");
}

/** Adds a teacher, or edits one when the form has an id. Admin only. */
export async function saveTeacher(_: FormState, form: FormData): Promise<FormState> {
  const parsed = teacherForm.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error) };
  const programIds = [...new Set(form.getAll("program_ids").map(String).filter((v) => UUID.test(v)))];
  const teacherId = id(form, "id");

  return run("admin", teacherId ? "Edited a teacher" : "Added a teacher", async () => {
    const admin = createAdminClient();
    let savedId = teacherId;
    if (teacherId) {
      const { error } = await admin.from("teachers").update(parsed.data).eq("id", teacherId);
      if (error) fail(error);
    } else {
      const { data, error } = await admin.from("teachers").insert(parsed.data).select("id").single();
      if (error || !data) fail(error);
      savedId = data.id;
    }
    // Replace the program list. Students already assigned keep their teacher.
    const { error: removed } = await admin.from("teacher_programs").delete().eq("teacher_id", savedId!);
    if (removed) fail(removed);
    if (programIds.length > 0) {
      const { error } = await admin.from("teacher_programs").insert(programIds.map((program_id) => ({ teacher_id: savedId!, program_id })));
      if (error) fail(error);
    }
    return { detail: `${parsed.data.full_name}: ${programIds.length} programs, limit ${parsed.data.max_students ?? "none"}, ${parsed.data.is_available ? "available" : "not available"}` };
  });
}

/** Available on/off, or archive / bring back. Admin only. */
export async function switchTeacher(_: FormState, form: FormData): Promise<FormState> {
  const teacherId = id(form, "id");
  const field = form.get("field") === "is_active" ? "is_active" : "is_available";
  const on = form.get("on") === "true";
  return run("admin", "Changed a teacher", async () => {
    if (!teacherId) return { refuse: "Unknown teacher." };
    const { data, error } = await createAdminClient().from("teachers").update(field === "is_active" ? { is_active: on } : { is_available: on }).eq("id", teacherId).select("full_name").maybeSingle();
    if (error) fail(error);
    if (!data) return { refuse: "Unknown teacher." };
    const what = field === "is_active" ? (on ? "brought back" : "archived") : on ? "available" : "not available";
    return { detail: `${data.full_name} ${what}` };
  });
}

/** Gives an enrolled student a teacher, or removes it (empty teacher). Admin and coordinator. */
export async function assignTeacher(_: FormState, form: FormData): Promise<FormState> {
  const applicationId = id(form, "application_id");
  const teacherId = id(form, "teacher_id");
  return run("coordinator", teacherId ? "Assigned a teacher" : "Removed a teacher", async (staff) => {
    if (!applicationId) return { refuse: "Unknown student." };
    const table = createAdminClient().from("teacher_assignments");
    if (!teacherId) {
      const { error } = await table.delete().eq("application_id", applicationId);
      if (error) fail(error);
      return { detail: "No teacher", applicationId, message: "Teacher removed." };
    }
    const { error } = await table.upsert({ application_id: applicationId, teacher_id: teacherId, assigned_by: staff.email, assigned_at: new Date().toISOString() }, { onConflict: "application_id" });
    if (error) fail(error);
    return { detail: `Teacher ${teacherId}`, applicationId, message: "Teacher assigned." };
  });
}

/**
 * Gives every enrolled student of a program who has no teacher the teacher
 * with the most free room, until nobody is free. Admin and coordinator.
 */
export async function autoAssign(_: FormState, form: FormData): Promise<FormState> {
  const programId = id(form, "program_id");
  return run("coordinator", "Auto-assigned teachers", async (staff) => {
    if (!programId) return { refuse: "Choose a program first." };
    const [teachers, waiting] = await Promise.all([readTeachers(), readStudents({ program: programId, teacher: "none" })]);
    if (waiting.length === 0) return { refuse: "Every enrolled student of this program already has a teacher." };
    const table = createAdminClient().from("teacher_assignments");
    let done = 0;
    // Oldest enrolments first.
    for (const student of waiting.reverse()) {
      const teacher = pickTeacher(teachers, programId);
      if (!teacher) break;
      const { error } = await table.insert({ application_id: student.application.id, teacher_id: teacher.id, assigned_by: staff.email });
      if (error) {
        // Someone else assigned this student meanwhile, or the teacher filled up: skip it.
        if (error.code === "23505" || error.code === "IM007") continue;
        fail(error);
      }
      teacher.students += 1;
      done += 1;
    }
    if (done === 0) return { refuse: "No teacher of this program has room. Add a teacher, raise a limit or mark one available." };
    const left = waiting.length - done;
    return { detail: `${done} students`, message: `${done} ${done === 1 ? "student" : "students"} assigned.${left ? ` ${left} still need a teacher: nobody else has room.` : ""}` };
  });
}
