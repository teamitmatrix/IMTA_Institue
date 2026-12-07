import "server-only";
import type { Database } from "@/types/database";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/notifications/email";
import { sendWhatsapp } from "@/lib/notifications/whatsapp";

type MessageInsert = Database["public"]["Tables"]["messages"]["Insert"];

export const MAX_ATTEMPTS = 3;
/** Older unsent messages are never sent: a reminder that arrives days late does harm. */
export const RETRY_WINDOW_HOURS = 24;

/** Logs a message as queued. Returns null when the same message already exists. */
export async function queueMessage(message: MessageInsert & { dedupe_key: string }): Promise<string | null> {
  const { data, error } = await createAdminClient().from("messages").insert(message).select("id").single();
  if (error?.code === "23505") return null;
  if (error) throw new Error(`message could not be queued: ${error.message}`);
  return data.id;
}

/** Sends queued or failed messages. Unconfigured channels leave the message queued. */
export async function deliverMessages(ids: string[]): Promise<void> {
  for (const id of ids) {
    try {
      await deliver(id);
    } catch (error) {
      console.error("[messages] delivery failed:", error instanceof Error ? error.message : error);
    }
  }
}

async function deliver(id: string): Promise<void> {
  const admin = createAdminClient();
  const { data: message } = await admin.from("messages").select("*").eq("id", id).maybeSingle();
  if (!message || !["queued", "failed"].includes(message.status) || message.attempts >= MAX_ATTEMPTS || !message.recipient) return;

  // Claim this attempt, so two workers can't send the same message.
  const { data: claimed, error } = await admin
    .from("messages")
    .update({ attempts: message.attempts + 1 })
    .eq("id", id)
    .eq("attempts", message.attempts)
    .select("id");
  if (error || !claimed?.length) return;

  const result =
    message.channel === "email"
      ? await sendEmail({
          to: message.recipient,
          subject: message.subject ?? "IMTA AI Institute",
          text: message.body ?? "",
          idempotencyKey: message.dedupe_key ?? id,
        })
      : await sendWhatsapp({ to: message.recipient, template: message.template, parameters: message.parameters });

  await admin
    .from("messages")
    .update(
      result.status === "sent"
        ? { status: "sent", provider_id: result.providerId, error: null, sent_at: new Date().toISOString() }
        : result.status === "failed"
          ? { status: "failed", error: result.error }
          : { attempts: message.attempts }, // skipped: not set up, so not an attempt
    )
    .eq("id", id);
}

/** Retries recent unsent messages (hourly job). */
export async function retryUnsent(now: Date): Promise<number> {
  const since = new Date(now.getTime() - RETRY_WINDOW_HOURS * 3_600_000).toISOString();
  const { data, error } = await createAdminClient()
    .from("messages")
    .select("id")
    .in("status", ["queued", "failed"])
    .lt("attempts", MAX_ATTEMPTS)
    .not("recipient", "is", null)
    .gte("created_at", since)
    .order("created_at")
    .limit(100);
  if (error) throw new Error(`unsent messages could not be read: ${error.message}`);
  await deliverMessages(data.map((row) => row.id));
  return data.length;
}
