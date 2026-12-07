import "server-only";
import type { Database } from "@/types/database";
import type { ApplicationStatus } from "@/types/enrollment";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatMoney } from "@/lib/enrollment/money";
import { parseProgramRow } from "@/lib/enrollment/parse";
import { notifyStudent } from "@/lib/notifications/student";
import { ProgramFullError, transition } from "@/lib/payments/status";

/**
 * Decisions staff make on an application. Callers check the role first; the
 * database checks the status rules, seat and scholarship limits and writes the
 * audit log. Messages are sent only when the status really changed.
 */
export type ReviewResult = { ok: true } | { ok: false; message: string };
type Application = Database["public"]["Tables"]["applications"]["Row"];

const changed: ReviewResult = { ok: false, message: "This application was already changed by someone else. Please reload." };
const REASON_MAX = 500;

async function load(id: string): Promise<Application | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const { data, error } = await createAdminClient().from("applications").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`application could not be read: ${error.message}`);
  return data;
}

async function move(app: Application, from: ApplicationStatus[], to: ApplicationStatus, actor: string, reason?: string): Promise<ReviewResult> {
  if (!from.includes(app.status)) return changed;
  try {
    return (await transition(app.id, app.status, to, actor, reason)) ? { ok: true } : changed;
  } catch (error) {
    if (error instanceof ProgramFullError) {
      return { ok: false, message: to === "confirmed" ? "All scholarship seats are used." : "The program is full." };
    }
    throw error;
  }
}

function cleanReason(reason: string): string | null {
  const text = reason.replace(/\s+/g, " ").trim().replace(/[.]+$/, "");
  return text.length >= 3 && text.length <= REASON_MAX ? text : null;
}
const badReason: ReviewResult = { ok: false, message: `Please write a reason (3 to ${REASON_MAX} characters). The student will see it.` };

export async function approve(id: string, actor: string): Promise<ReviewResult> {
  const app = await load(id);
  if (!app) return changed;
  const result = await move(app, ["needs_review", "scholarship_review"], "confirmed", actor);
  // The same message for everyone: it never mentions a scholarship.
  if (result.ok) await notifyStudent(id, "enrolment_confirmed");
  return result;
}

export async function requestInfo(id: string, actor: string, reason: string): Promise<ReviewResult> {
  const text = cleanReason(reason);
  if (!text) return badReason;
  const app = await load(id);
  if (!app) return changed;
  const result = await move(app, ["needs_review"], "info_requested", actor, text);
  if (result.ok) await notifyStudent(id, "info_needed", { once: new Date().toISOString(), extra: { reason: text } });
  return result;
}

export async function reject(id: string, actor: string, reason: string): Promise<ReviewResult> {
  const text = cleanReason(reason);
  if (!text) return badReason;
  const app = await load(id);
  if (!app) return changed;
  const result = await move(app, ["needs_review", "scholarship_review"], "rejected", actor, text);
  if (result.ok) {
    const offer = app.is_scholarship ? await groupPriceOffer(app.program_id) : "";
    await notifyStudent(id, "application_rejected", { extra: { reason: text + offer } });
  }
  return result;
}

/** A kind way on for a scholarship that can't be given, at the live group price. */
async function groupPriceOffer(programId: string): Promise<string> {
  const { data } = await createAdminClient().from("programs").select("*").eq("id", programId).maybeSingle();
  const group = parseProgramRow(data)?.prices.PK.group;
  return group ? `. You are welcome to join at our group price of ${formatMoney("PKR", group)}` : "";
}

export async function cancel(id: string, actor: string, reason: string, to: "cancelled" | "refunded"): Promise<ReviewResult> {
  const text = cleanReason(reason);
  if (!text) return badReason;
  const app = await load(id);
  return app ? move(app, ["confirmed"], to, actor, text) : changed;
}

/** Gives a freed seat to a waitlisted applicant and starts their payment window. */
export async function offerSeat(id: string, actor: string): Promise<ReviewResult> {
  const app = await load(id);
  if (!app) return changed;
  const result = await move(app, ["waitlisted"], "submitted", actor, "Seat offered from the waitlist");
  if (!result.ok) return result;
  const once = new Date().toISOString();
  if (app.is_scholarship) {
    await transition(id, "submitted", "scholarship_review", actor);
    await notifyStudent(id, "scholarship_received", { once });
  } else if (app.payment_method === "stripe") {
    const { data } = await createAdminClient().from("site_settings").select("value").eq("key", "payment_expiry_hours").maybeSingle();
    await notifyStudent(id, "payment_reminder_card", { once, extra: { hours_left: String(data?.value ?? 72) } });
  } else {
    await notifyStudent(id, "application_received_pk", { once });
  }
  return result;
}

export async function resendConfirmation(id: string, actor: string): Promise<ReviewResult> {
  const app = await load(id);
  if (app?.status !== "confirmed") return changed;
  await notifyStudent(id, "enrolment_confirmed", { once: new Date().toISOString() });
  await logStaffAction(actor, "Resent the confirmation", null, id);
  return { ok: true };
}

export async function editName(id: string, actor: string, name: string): Promise<ReviewResult> {
  const clean = name.replace(/\s+/g, " ").trim();
  if (clean.length < 2 || clean.length > 80) return { ok: false, message: "The name must be 2 to 80 characters." };
  const app = await load(id);
  if (!app) return changed;
  const { error } = await createAdminClient().from("applications").update({ full_name: clean }).eq("id", id);
  if (error) throw new Error(`name could not be saved: ${error.message}`);
  await logStaffAction(actor, "Changed the name", `${app.full_name} → ${clean}`, id);
  return { ok: true };
}

/** Moves a confirmed student to the next cohort of the same program. */
export async function moveToNextCohort(id: string, actor: string): Promise<ReviewResult> {
  const app = await load(id);
  if (app?.status !== "confirmed") return changed;
  const admin = createAdminClient();
  const { data: current, error } = await admin.from("programs").select("slug, cohort").eq("id", app.program_id).single();
  if (error) throw new Error(`program could not be read: ${error.message}`);
  const { data: next, error: nextError } = await admin
    .from("programs")
    .select("id, cohort")
    .eq("slug", current.slug)
    .eq("cohort", current.cohort + 1)
    .maybeSingle();
  if (nextError) throw new Error(`next cohort could not be read: ${nextError.message}`);
  if (!next) return { ok: false, message: "There is no next cohort yet. Add it in Settings first." };

  const { error: moveError } = await admin.from("applications").update({ program_id: next.id }).eq("id", id).eq("status", "confirmed");
  if (moveError?.code === "IM002") return { ok: false, message: "The next cohort is full." };
  if (moveError?.code === "IM003") return { ok: false, message: "All scholarship seats in the next cohort are used." };
  if (moveError?.code === "23505") return { ok: false, message: "This person already has an application in the next cohort." };
  if (moveError) throw new Error(`cohort could not be changed: ${moveError.message}`);
  await logStaffAction(actor, "Moved to the next cohort", `Cohort ${current.cohort} → ${next.cohort}`, id);
  return { ok: true };
}

/** A coordinator sent a WhatsApp message by hand (wa.me fallback). */
export async function markSentByHand(messageId: string, actor: string): Promise<ReviewResult> {
  if (!/^[0-9a-f-]{36}$/.test(messageId)) return changed;
  const { data, error } = await createAdminClient()
    .from("messages")
    .update({ status: "sent", provider_id: `by hand: ${actor}`, error: null, sent_at: new Date().toISOString() })
    .eq("id", messageId)
    .eq("channel", "whatsapp")
    .in("status", ["queued", "failed"])
    .select("id");
  if (error) throw new Error(`message could not be updated: ${error.message}`);
  return data.length > 0 ? { ok: true } : { ok: false, message: "This message was already sent." };
}

export async function logStaffAction(actor: string, action: string, detail: string | null = null, applicationId: string | null = null): Promise<void> {
  const { error } = await createAdminClient().from("staff_log").insert({ actor, action, detail, application_id: applicationId });
  if (error) throw new Error(`action could not be logged: ${error.message}`);
}
