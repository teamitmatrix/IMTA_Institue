import { site } from "@/data/site";
import { answer } from "@/lib/chatbot/answer";
import { chatSchema, latestQuestion } from "@/lib/chatbot/messages";
import { memoryRateLimit } from "@/lib/security/memory-rate-limit";
import { rateLimit } from "@/lib/security/rate-limit";
import { getRequestMeta } from "@/lib/security/request";

export const maxDuration = 45;

/** Answers per day for the whole site: a ceiling on the OpenAI bill. */
const DAILY_LIMIT = 2000;

const reply = (status: number, message: string) => Response.json({ message }, { status, headers: { "Cache-Control": "no-store" } });

/** In development nothing is written to the database. */
const allow = (key: string, limit: number, seconds: number) =>
  process.env.NODE_ENV === "production" ? rateLimit(key, limit, seconds) : memoryRateLimit(key, { limit, windowMs: seconds * 1000 });

/** Website chat. Nothing is stored: the browser sends the last few messages each time. */
export async function POST(request: Request) {
  // Only our own pages may spend the OpenAI budget.
  const from = request.headers.get("sec-fetch-site");
  if ((from && from !== "same-origin") || !request.headers.get("content-type")?.startsWith("application/json")) return reply(403, "Not allowed.");
  if (!process.env.OPENAI_API_KEY) return reply(503, `The chat is not available. Please email ${site.contactEmail}.`);

  const text = await request.text().catch(() => "");
  if (text.length > 24_000) return reply(413, "That message is too long.");
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch {
    return reply(400, "Please type a question.");
  }
  const parsed = chatSchema.safeParse(input);
  if (!parsed.success || !latestQuestion(parsed.data.messages)) return reply(400, "Please type a question of up to 500 characters.");

  try {
    const ip = (await getRequestMeta()).ipHash.slice(0, 40);
    if (!(await allow(`chat:min:${ip}`, 8, 60)) || !(await allow(`chat:hour:${ip}`, 60, 3600))) {
      return reply(429, "You're sending messages quickly. Please wait a minute and try again.");
    }
    if (!(await allow("chat:day", DAILY_LIMIT, 86_400))) {
      console.error("[chat] daily limit reached");
      return reply(429, `The chat has reached its limit for today. Please email ${site.contactEmail}.`);
    }
    return Response.json({ answer: await answer(parsed.data.messages) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[chat]", error instanceof Error ? error.message : "unknown error");
    return reply(502, `I couldn't answer right now. Please try again, or email ${site.contactEmail}.`);
  }
}
