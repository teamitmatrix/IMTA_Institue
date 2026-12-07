import * as z from "zod/mini";

export const MAX_QUESTION = 500;
/** Messages sent along for follow-up questions, including the new one. */
export const MAX_MESSAGES = 9;

export const chatSchema = z.object({
  messages: z.array(
    z.object({ role: z.enum(["user", "assistant"]), content: z.string().check(z.trim(), z.minLength(1), z.maxLength(2000)) }),
  ).check(z.minLength(1), z.maxLength(MAX_MESSAGES)),
});

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

/** The new question, or null if the conversation doesn't end with a usable one. */
export function latestQuestion(messages: ChatMessage[]): string | null {
  const last = messages.at(-1);
  return last?.role === "user" && last.content.length <= MAX_QUESTION ? last.content : null;
}

/** What to search for: the question, and the question joined to the one before it ("aur us ki fees?"). */
export function searchQueries(messages: ChatMessage[]): string[] {
  const asked = messages.filter((m) => m.role === "user").map((m) => m.content.slice(0, MAX_QUESTION));
  const question = asked.at(-1) ?? "";
  const previous = asked.at(-2);
  return previous ? [question, `${previous}\n${question}`] : [question];
}

export type AnswerPart = { text: string; href?: string };

const LINK =
  /(https:\/\/(?:www\.)?(?:imta\.io|institute\.imta\.io|facebook\.com|instagram\.com)(?![.]?[\w@:-])(?:\/[^\s)\]]*)?|institute@imta\.io|(?<![\w/.])\/(?:apply|courses|flagship|for-teams|faq|about|explore|privacy|terms)(?![\w-])[\w\-/?=&#]*)/g;

/** Splits an answer into text and links. Only our own pages, email and profiles become links. */
export function answerParts(answer: string): AnswerPart[] {
  const plain = answer.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label: string, url: string) => (label === url ? url : `${label} (${url})`)).replace(/\*\*|`/g, "");
  return plain.split(LINK).flatMap((text, i): AnswerPart[] => {
    if (!text) return [];
    if (i % 2 === 0) return [{ text }];
    const trail = /[.,!?;:]+$/.exec(text)?.[0] ?? "";
    const link = trail ? text.slice(0, -trail.length) : text;
    return [{ text: link, href: link.includes("@") ? `mailto:${link}` : link }, ...(trail ? [{ text: trail }] : [])];
  });
}
