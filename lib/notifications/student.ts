import "server-only";
import { siteUrl } from "@/lib/env/public";
import { createAdminClient } from "@/lib/supabase/admin";
import { readEnrollmentSettings } from "@/lib/data/enrollment-settings";
import { formatMoney } from "@/lib/enrollment/money";
import { formatCohortDate } from "@/lib/utils/enrollment-format";
import { deliverMessages, queueMessage } from "@/lib/notifications/outbox";
import { readListSetting, readTextSetting } from "@/lib/notifications/settings";
import { renderTemplate, type AdminTemplate, type StudentTemplate } from "@/lib/notifications/templates";

type Extra = Record<string, string>;

/**
 * Queues a student message on WhatsApp and email, then sends it. Each template
 * is sent once per application; pass `once` for a message that may repeat
 * (e.g. the second time information is requested). Never throws.
 */
export async function notifyStudent(applicationId: string, template: StudentTemplate, options: { once?: string; extra?: Extra } = {}): Promise<void> {
  try {
    const context = await loadContext(applicationId);
    const message = renderTemplate(template, { ...context.variables, ...options.extra });
    const key = `${applicationId}:${template}:${options.once ?? ""}`;
    const shared = { application_id: applicationId, audience: "student" as const, template, body: message.text };
    const ids = await Promise.all([
      queueMessage({ ...shared, channel: "email", recipient: context.email, subject: message.subject, dedupe_key: `${key}:email` }),
      queueMessage({ ...shared, channel: "whatsapp", recipient: context.whatsapp, parameters: message.parameters, dedupe_key: `${key}:whatsapp` }),
    ]);
    await deliverMessages(ids.filter((id): id is string => id !== null));
  } catch (error) {
    console.error(`[notify] ${template} failed:`, error instanceof Error ? error.message : error);
  }
}

/** Alerts the admin numbers and email from Settings. Never throws. */
export async function notifyAdmin(applicationId: string, template: AdminTemplate, options: { once?: string; extra?: Extra } = {}): Promise<void> {
  try {
    const [context, numbers, email] = await Promise.all([
      loadContext(applicationId),
      readListSetting("admin_alert_numbers"),
      readTextSetting("notification_email"),
    ]);
    const message = renderTemplate(template, { ...context.variables, ...options.extra });
    const key = `${applicationId}:${template}:${options.once ?? ""}`;
    const shared = { application_id: applicationId, audience: "admin" as const, template, body: message.text };
    const ids = await Promise.all([
      queueMessage({ ...shared, channel: "email", recipient: email, subject: message.subject, dedupe_key: `${key}:email` }),
      ...numbers.map((number) =>
        queueMessage({ ...shared, channel: "whatsapp", recipient: number, parameters: message.parameters, dedupe_key: `${key}:whatsapp:${number}` }),
      ),
    ]);
    await deliverMessages(ids.filter((id): id is string => id !== null));
  } catch (error) {
    console.error(`[notify] ${template} failed:`, error instanceof Error ? error.message : error);
  }
}

async function loadContext(applicationId: string) {
  const admin = createAdminClient();
  const { data: app, error } = await admin.from("applications").select("*").eq("id", applicationId).single();
  if (error) throw new Error(`application could not be read: ${error.message}`);
  const [{ data: program, error: programError }, settings, accounts] = await Promise.all([
    admin.from("programs").select("name, start_date, schedule_text").eq("id", app.program_id).single(),
    readEnrollmentSettings(),
    readAccounts(app.payment_method),
  ]);
  if (programError) throw new Error(`program could not be read: ${programError.message}`);

  return {
    email: app.email,
    whatsapp: app.whatsapp_e164,
    variables: {
      name: app.full_name,
      program: program.name,
      amount: formatMoney(app.price_currency, Number(app.price_amount)).replace(/^\w+ /, ""),
      payment_details: accounts || "the account we will share with you.",
      application_id: app.public_ref,
      upload_link: `${siteUrl}/pay/${app.token}`,
      welcome_link: `${siteUrl}/welcome/${app.welcome_token}`,
      admin_link: `${siteUrl}/admin`,
      start_date: formatCohortDate(program.start_date),
      schedule: program.schedule_text ?? "schedule on your welcome page",
      hold_hours: String(settings.paymentExpiryHours),
      hours_left: String(settings.paymentExpiryHours - settings.paymentReminderHours),
    } satisfies Extra,
  };
}

async function readAccounts(method: string): Promise<string> {
  if (method !== "bank" && method !== "jazzcash" && method !== "easypaisa") return "";
  const { data, error } = await createAdminClient()
    .from("payment_accounts")
    .select("account_title, account_number, bank_name")
    .eq("method", method)
    .eq("is_active", true);
  if (error) throw new Error(`payment accounts could not be read: ${error.message}`);
  return (data ?? []).map((a) => [a.bank_name, a.account_title, a.account_number].filter(Boolean).join(", ")).join(" or ");
}
