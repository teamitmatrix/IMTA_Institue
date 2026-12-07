import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { readEnrollmentSettings } from "@/lib/data/enrollment-settings";
import { notifyAdmin, notifyStudent } from "@/lib/notifications/student";
import { retryUnsent } from "@/lib/notifications/outbox";
import { processProofs } from "@/lib/payments/proofs";
import { closeCheckout } from "@/lib/payments/stripe";
import { remindClasses } from "@/lib/notifications/classes";
import { transition } from "@/lib/payments/status";

const HOUR = 3_600_000;
const BATCH = 100;
/** The second ("last call") reminder goes this many hours before the hold ends. */
export const LAST_CALL_HOURS = 4;
/** Expired, never-paid applications are deleted this many days after they expire (time to reopen one by hand). */
export const DELETE_EXPIRED_AFTER_DAYS = 7;

/** Hours after submitting when the second reminder goes; null when there is no room for one. */
export function lastCallAt(reminderHours: number, expiryHours: number): number | null {
  const at = expiryHours - Math.min(LAST_CALL_HOURS, (expiryHours - reminderHours) / 2);
  return at > reminderHours ? at : null;
}

/**
 * The hourly job (Build Spec: "Reminders"). Every step is safe to repeat, and
 * one failing application never stops the others.
 */
export async function runHourlyJob(now: Date) {
  const settings = await readEnrollmentSettings();
  const ago = (hours: number) => new Date(now.getTime() - hours * HOUR).toISOString();
  const expiryCutoff = ago(settings.paymentExpiryHours);

  return {
    expired: await step("expire", () => expireUnpaid(expiryCutoff)),
    reminded: await step("remind", () => remind(ago(settings.paymentReminderHours), expiryCutoff)),
    lastCalls: await step("last call", () => {
      const at = lastCallAt(settings.paymentReminderHours, settings.paymentExpiryHours);
      return at === null ? Promise.resolve(0) : lastCall(ago(at), expiryCutoff, settings.paymentExpiryHours - at);
    }),
    expiredDeleted: await step("delete expired", () => deleteExpiredUnpaid(ago(DELETE_EXPIRED_AFTER_DAYS * 24))),
    reprocessed: await step("reprocess", () => reprocessStuck(new Date(now.getTime() - 10 * 60_000).toISOString())),
    reviewAlerts: await step("review alerts", () => alertWaitingReviews(ago(settings.reviewAlertHours), settings.reviewAlertHours)),
    classReminders: await step("class reminders", () => remindClasses(now)),
    messagesRetried: await step("messages", () => retryUnsent(now)),
    filesExpired: await step("retention", () => deleteOldFiles(now)),
    uploadsDeleted: await step("uploads", () => deleteAbandonedStudentIds(now)),
  };
}

/** null = the step failed; it is logged and the rest still runs. */
async function step(name: string, run: () => Promise<number>): Promise<number | null> {
  try {
    return await run();
  } catch (error) {
    console.error(`[hourly] ${name} failed:`, error instanceof Error ? error.message : error);
    return null;
  }
}

/** Runs `act` for each row; counts successes. */
async function each<T>(rows: T[], act: (row: T) => Promise<boolean>): Promise<number> {
  let done = 0;
  for (const row of rows) {
    try {
      if (await act(row)) done++;
    } catch (error) {
      console.error("[hourly] row failed:", error instanceof Error ? error.message : error);
    }
  }
  return done;
}

async function expireUnpaid(cutoff: string): Promise<number> {
  const { data, error } = await createAdminClient()
    .from("applications")
    .select("id, payment_method, stripe_checkout_session_id")
    .eq("status", "submitted")
    .lte("submitted_at", cutoff)
    .order("submitted_at")
    .limit(BATCH);
  if (error) throw new Error(error.message);
  return each(data, async (app) => {
    if (app.stripe_checkout_session_id && !(await closeCheckout(app.stripe_checkout_session_id))) return false;
    return transition(app.id, "submitted", "expired", "system", "No payment received in time");
  });
}

async function remind(reminderCutoff: string, expiryCutoff: string): Promise<number> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("applications")
    .select("id, payment_method, submitted_at")
    .eq("status", "submitted")
    .eq("is_scholarship", false)
    .is("reminder_sent_at", null)
    .lte("submitted_at", reminderCutoff)
    .gt("submitted_at", expiryCutoff)
    .order("submitted_at")
    .limit(BATCH);
  if (error) throw new Error(error.message);
  return each(data, async (app) => {
    // Claimed first: one reminder per payment window, even if two jobs overlap.
    const { data: claimed, error: claimError } = await admin
      .from("applications")
      .update({ reminder_sent_at: new Date().toISOString() })
      .eq("id", app.id)
      .eq("status", "submitted")
      .is("reminder_sent_at", null)
      .select("id");
    if (claimError) throw new Error(claimError.message);
    if (claimed.length === 0) return false;
    await notifyStudent(app.id, app.payment_method === "stripe" ? "payment_reminder_card" : "payment_reminder", {
      once: app.submitted_at ?? undefined,
    });
    return true;
  });
}

/**
 * The second reminder. The message log's unique key keeps it to one per
 * payment window (overlapping jobs can't send it twice); it only goes after
 * the first reminder.
 */
async function lastCall(cutoff: string, expiryCutoff: string, hoursLeft: number): Promise<number> {
  const { data, error } = await createAdminClient()
    .from("applications")
    .select("id, payment_method, submitted_at")
    .eq("status", "submitted")
    .eq("is_scholarship", false)
    .not("reminder_sent_at", "is", null)
    .lte("submitted_at", cutoff)
    .gt("submitted_at", expiryCutoff)
    .order("submitted_at")
    .limit(BATCH);
  if (error) throw new Error(error.message);
  return each(data, async (app) => {
    await notifyStudent(app.id, app.payment_method === "stripe" ? "payment_reminder_card" : "payment_reminder", {
      once: `${app.submitted_at ?? ""}:last`,
      extra: { hours_left: String(Math.round(hoursLeft)) },
    });
    return true;
  });
}

/**
 * Deletes applications that expired without any payment, a week after they
 * expired. Never touches one with an uploaded payment, a card payment, a
 * scholarship request, or one reopened by staff (the delete re-checks the
 * status and time). Their student ID file goes too.
 */
async function deleteExpiredUnpaid(cutoff: string): Promise<number> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("applications")
    .select("id, student_id_path, stripe_checkout_session_id, is_scholarship")
    .eq("status", "expired")
    .lte("status_changed_at", cutoff)
    .order("status_changed_at")
    .limit(BATCH);
  if (error) throw new Error(error.message);
  if (data.length === 0) return 0;

  const { data: proofs, error: proofError } = await admin.from("payment_proofs").select("application_id").in("application_id", data.map((a) => a.id));
  if (proofError) throw new Error(proofError.message);
  const paidSomething = new Set(proofs.map((p) => p.application_id));
  const { data: events, error: eventError } = await admin.from("stripe_events").select("application_id").in("application_id", data.map((a) => a.id));
  if (eventError) throw new Error(eventError.message);
  for (const e of events) if (e.application_id) paidSomething.add(e.application_id);

  return each(data, async (app) => {
    if (app.is_scholarship || paidSomething.has(app.id)) return false;
    const { data: gone, error: deleteError } = await admin
      .from("applications")
      .delete()
      .eq("id", app.id)
      .eq("status", "expired")
      .lte("status_changed_at", cutoff)
      .select("id");
    if (deleteError) throw new Error(deleteError.message);
    if (gone.length === 0) return false;
    if (app.student_id_path) await admin.storage.from("student-ids").remove([app.student_id_path]);
    return true;
  });
}

async function reprocessStuck(cutoff: string): Promise<number> {
  const { data, error } = await createAdminClient()
    .from("applications")
    .select("id")
    .eq("status", "payment_submitted")
    .lte("status_changed_at", cutoff)
    .limit(5); // each one can take a minute of AI time
  if (error) throw new Error(error.message);
  return each(data, async (app) => {
    await processProofs(app.id);
    return true;
  });
}

async function alertWaitingReviews(cutoff: string, hours: number): Promise<number> {
  const { data, error } = await createAdminClient()
    .from("applications")
    .select("id, status_changed_at")
    .eq("status", "needs_review")
    .lte("status_changed_at", cutoff)
    .order("status_changed_at")
    .limit(BATCH);
  if (error) throw new Error(error.message);
  // The message log keeps this to one alert per wait.
  return each(data, async (app) => {
    await notifyAdmin(app.id, "admin_review_waiting", { once: app.status_changed_at, extra: { hours: String(hours) } });
    return true;
  });
}

/** Student IDs uploaded for an application that was never submitted. */
async function deleteAbandonedStudentIds(now: Date): Promise<number> {
  const admin = createAdminClient();
  const bucket = admin.storage.from("student-ids");
  const { data: files, error } = await bucket.list("pending", { limit: BATCH, sortBy: { column: "created_at", order: "asc" } });
  if (error) throw new Error(error.message);
  const old = files.filter((f) => f.created_at && now.getTime() - Date.parse(f.created_at) > 24 * HOUR).map((f) => `pending/${f.name}`);
  if (old.length === 0) return 0;

  const { data: used, error: usedError } = await admin.from("applications").select("student_id_path").in("student_id_path", old);
  if (usedError) throw new Error(usedError.message);
  const keep = new Set(used.map((row) => row.student_id_path));
  const remove = old.filter((path) => !keep.has(path));
  if (remove.length > 0) await bucket.remove(remove);
  return remove.length;
}

/** Screenshots and student IDs are deleted 6 months after the cohort ends (Privacy Policy). */
async function deleteOldFiles(now: Date): Promise<number> {
  const admin = createAdminClient();
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - 6);
  const { data: programs, error } = await admin.from("programs").select("id").lt("end_date", cutoff.toISOString().slice(0, 10));
  if (error) throw new Error(error.message);
  let deleted = 0;
  for (const program of programs) {
    const { data: ids, error: idError } = await admin
      .from("applications")
      .select("id, student_id_path")
      .eq("program_id", program.id)
      .not("student_id_path", "is", null)
      .limit(BATCH);
    if (idError) throw new Error(idError.message);
    if (ids.length > 0) {
      const { error: removeError } = await admin.storage.from("student-ids").remove(ids.flatMap((row) => row.student_id_path ?? []));
      if (removeError) throw new Error(removeError.message);
      await admin.from("applications").update({ student_id_path: null }).in("id", ids.map((row) => row.id));
      deleted += ids.length;
    }

    const { data: applications, error: applicationsError } = await admin
      .from("applications")
      .select("id")
      .eq("program_id", program.id)
      .order("id")
      .limit(1000);
    if (applicationsError) throw new Error(applicationsError.message);
    const proofs: { id: string; file_path: string | null }[] = [];
    for (let i = 0; i < applications.length; i += BATCH) {
      const { data, error: proofError } = await admin
        .from("payment_proofs")
        .select("id, file_path")
        .in("application_id", applications.slice(i, i + BATCH).map((row) => row.id))
        .not("file_path", "is", null);
      if (proofError) throw new Error(proofError.message);
      proofs.push(...data);
    }
    if (proofs.length > 0) {
      const { error: removeError } = await admin.storage.from("payment-proofs").remove(proofs.flatMap((row) => row.file_path ?? []));
      if (removeError) throw new Error(removeError.message);
      // The fields that were read and the status history stay.
      await admin.from("payment_proofs").update({ file_path: null, file_deleted_at: now.toISOString() }).in("id", proofs.map((row) => row.id));
      deleted += proofs.length;
    }
  }
  return deleted;
}
