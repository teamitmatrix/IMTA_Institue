import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

const same = (a: string, b: string) => {
  const hash = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(hash(a), hash(b));
};

/** Meta's one-time check of the webhook address. */
export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const secret = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;
  if (!secret || params.get("hub.mode") !== "subscribe" || !same(params.get("hub.verify_token") ?? "", secret)) {
    return new Response("Forbidden", { status: 403 });
  }
  return new Response(params.get("hub.challenge") ?? "", { headers: { "Content-Type": "text/plain" } });
}

type Payload = { entry?: { changes?: { value?: { statuses?: { id?: string; status?: string; errors?: { title?: string }[] }[] } }[] }[] };

/** Delivery results for sent messages. Unsigned requests are rejected. */
export async function POST(request: Request): Promise<Response> {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret) return new Response("Not configured", { status: 503 });
  const body = await request.text();
  const expected = `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
  if (!same(request.headers.get("x-hub-signature-256") ?? "", expected)) return new Response("Invalid signature", { status: 401 });

  let payload: Payload;
  try {
    payload = JSON.parse(body) as Payload;
  } catch {
    return new Response("Invalid body", { status: 400 });
  }
  const admin = createAdminClient();
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const status of change.value?.statuses ?? []) {
        if (!status.id) continue;
        const update =
          status.status === "delivered" || status.status === "read"
            ? { status: "delivered" as const }
            : status.status === "failed"
              ? { status: "failed" as const, error: status.errors?.[0]?.title?.slice(0, 200) ?? "not delivered" }
              : null;
        if (!update) continue;
        const { error } = await admin.from("messages").update(update).eq("provider_id", status.id).eq("channel", "whatsapp");
        if (error) return new Response("Try again", { status: 500 });
      }
    }
  }
  return Response.json({ received: true });
}
