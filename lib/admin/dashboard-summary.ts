import type { ApplicationStatus } from "@/types/enrollment";

/** Pure counting for the admin dashboard. No database access, so it is unit-tested. */

export type Stage = "enrolled" | "paid" | "awaitingPayment" | "inReview" | "scholarship" | "waitlisted" | "closed";

/** What each status means for fees. */
export const stageOf: Record<ApplicationStatus, Stage> = {
  confirmed: "enrolled",
  paid: "paid",
  submitted: "awaitingPayment",
  payment_submitted: "inReview",
  needs_review: "inReview",
  info_requested: "inReview",
  scholarship_review: "scholarship",
  waitlisted: "waitlisted",
  rejected: "closed",
  expired: "closed",
  cancelled: "closed",
  refunded: "closed",
};

export const stageLabel: Record<Stage, string> = {
  enrolled: "Enrolled",
  paid: "Paid, confirming",
  awaitingPayment: "Fee not paid yet",
  inReview: "Payment in review",
  scholarship: "Scholarship request",
  waitlisted: "Waitlist",
  closed: "Closed",
};

export interface SummaryApplication {
  id: string;
  program_id: string;
  status: ApplicationStatus;
  is_scholarship: boolean;
  price_amount: number | string;
  price_currency: string;
}

export interface SummaryProgram {
  id: string;
  name: string;
  cohort: number;
  is_current: boolean;
  seat_limit: number | null;
}

export type Money = { currency: string; amount: number }[];

export interface ProgramSummary {
  id: string;
  name: string;
  cohort: number;
  isCurrent: boolean;
  seatLimit: number | null;
  counts: Record<Stage, number>;
  received: Money;
  pending: Money;
}

const emptyCounts = (): Record<Stage, number> => ({ enrolled: 0, paid: 0, awaitingPayment: 0, inReview: 0, scholarship: 0, waitlisted: 0, closed: 0 });

function add(totals: Map<string, number>, currency: string, amount: number) {
  if (amount > 0) totals.set(currency, (totals.get(currency) ?? 0) + amount);
}
const sorted = (totals: Map<string, number>): Money =>
  [...totals].map(([currency, amount]) => ({ currency, amount })).sort((a, b) => a.currency.localeCompare(b.currency));

/**
 * Fees received = enrolled or paid (not refunded). Fees pending = not paid yet
 * or payment in review. Scholarships are free, so they count in neither.
 */
export function summarize(applications: SummaryApplication[], programs: SummaryProgram[]) {
  const counts = emptyCounts();
  const received = new Map<string, number>();
  const pending = new Map<string, number>();
  const perProgram = new Map(programs.map((p) => [p.id, { counts: emptyCounts(), received: new Map<string, number>(), pending: new Map<string, number>() }]));

  for (const a of applications) {
    const stage = stageOf[a.status];
    const amount = a.is_scholarship ? 0 : Number(a.price_amount);
    const mine = perProgram.get(a.program_id);
    counts[stage] += 1;
    if (mine) mine.counts[stage] += 1;
    if (stage === "enrolled" || stage === "paid") {
      add(received, a.price_currency, amount);
      if (mine) add(mine.received, a.price_currency, amount);
    }
    if (stage === "awaitingPayment" || stage === "inReview") {
      add(pending, a.price_currency, amount);
      if (mine) add(mine.pending, a.price_currency, amount);
    }
  }

  const rows: ProgramSummary[] = programs
    .map((p) => {
      const mine = perProgram.get(p.id)!;
      return { id: p.id, name: p.name, cohort: p.cohort, isCurrent: p.is_current, seatLimit: p.seat_limit, counts: mine.counts, received: sorted(mine.received), pending: sorted(mine.pending) };
    })
    // Current cohorts first; old cohorts only if they ever had applications.
    .filter((p) => p.isCurrent || Object.values(p.counts).some((n) => n > 0))
    .sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent) || a.name.localeCompare(b.name) || b.cohort - a.cohort);

  return { counts, received: sorted(received), pending: sorted(pending), programs: rows };
}

// ── Teachers ────────────────────────────────────────────────────────────────

export interface TeacherLoad {
  id: string;
  full_name: string;
  is_active: boolean;
  is_available: boolean;
  max_students: number | null;
  programIds: string[];
  /** Enrolled students assigned now. */
  students: number;
}

/** Can take one more student of this program. */
export function canTake(teacher: TeacherLoad, programId: string): boolean {
  return (
    teacher.is_active &&
    teacher.is_available &&
    teacher.programIds.includes(programId) &&
    (teacher.max_students === null || teacher.students < teacher.max_students)
  );
}

/**
 * The teacher a new student of this program should get: the one with the most
 * free room (share of their limit used; no limit counts as the student count
 * against 1000). Ties go to the fewest students, then by name. null = nobody free.
 */
export function pickTeacher(teachers: TeacherLoad[], programId: string): TeacherLoad | null {
  const used = (t: TeacherLoad) => t.students / (t.max_students ?? 1000);
  return (
    teachers
      .filter((t) => canTake(t, programId))
      .sort((a, b) => used(a) - used(b) || a.students - b.students || a.full_name.localeCompare(b.full_name))[0] ?? null
  );
}
