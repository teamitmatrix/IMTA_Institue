import "server-only";

export type EmailResult = { status: "sent"; providerId: string | null } | { status: "failed"; error: string } | { status: "skipped" };

/** Sends one plain-text email through Resend. "skipped" when email isn't configured yet. */
export async function sendEmail(message: { to: string; subject: string; text: string; replyTo?: string; idempotencyKey?: string }): Promise<EmailResult> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return { status: "skipped" };

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        ...(message.idempotencyKey ? { "Idempotency-Key": message.idempotencyKey } : {}),
      },
      body: JSON.stringify({ from, to: [message.to], subject: message.subject, text: message.text, reply_to: message.replyTo }),
      signal: AbortSignal.timeout(10_000),
    });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) return { status: "failed", error: `HTTP ${response.status}` };
    const id = typeof body === "object" && body && "id" in body ? String(body.id) : null;
    return { status: "sent", providerId: id };
  } catch (error) {
    return { status: "failed", error: error instanceof Error ? error.message : "unknown error" };
  }
}
