import "server-only";
import type { EmailResult } from "@/lib/notifications/email";
import { readFlagSetting } from "@/lib/notifications/settings";

/** Sends an approved template through the WhatsApp Cloud API. "skipped" until it is set up and enabled. */
export async function sendWhatsapp(message: { to: string; template: string; parameters: string[] }): Promise<EmailResult> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneId || !(await readFlagSetting("whatsapp_enabled"))) return { status: "skipped" };

  try {
    const response = await fetch(`https://graph.facebook.com/v23.0/${phoneId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: message.to.replace("+", ""),
        type: "template",
        template: {
          name: message.template,
          language: { code: "en" },
          components: message.parameters.length
            ? [{ type: "body", parameters: message.parameters.map((text) => ({ type: "text", text: oneLine(text) })) }]
            : [],
        },
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return { status: "failed", error: `HTTP ${response.status}` };
    const body = (await response.json().catch(() => null)) as { messages?: { id?: string }[] } | null;
    return { status: "sent", providerId: body?.messages?.[0]?.id ?? null };
  } catch (error) {
    return { status: "failed", error: error instanceof Error ? error.message : "unknown error" };
  }
}

/** Meta rejects parameters with newlines, tabs or long runs of spaces. */
function oneLine(text: string): string {
  return text.replace(/\s*\n\s*/g, "; ").replace(/\s+/g, " ").trim() || "-";
}
