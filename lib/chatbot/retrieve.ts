import "server-only";
import embeddings from "@/chatbot/embeddings.json";
import { getCourseOfferings } from "@/lib/data/cohort";
import { readEnrollmentSettings } from "@/lib/data/enrollment-settings";
import { getPrograms } from "@/lib/data/programs";
import { decodeAll, embed, findMatches } from "@/lib/chatbot/embeddings";
import { buildKnowledge } from "@/lib/chatbot/knowledge";
import type { KnowledgeChunk } from "@/types/chatbot";

let vectors: ReturnType<typeof decodeAll> | undefined;

/** The chunks that best answer the visitor (any of these wordings), with current prices and dates. Call from a route handler. */
export async function retrieve(queries: string[], limit = 5): Promise<(KnowledgeChunk & { score: number })[]> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is not set.");
  if (embeddings.vectors.length === 0) throw new Error("No embeddings yet. Run `npm run chatbot:embed`.");
  vectors ??= decodeAll(embeddings.vectors);
  const [queryVectors, programs, offerings, settings] = await Promise.all([embed(queries, apiKey), getPrograms(), getCourseOfferings(), readEnrollmentSettings()]);
  const byId = new Map(buildKnowledge({ programs, offerings, settings, now: new Date() }).map((c) => [c.id, c]));
  const all = vectors;
  const best = new Map<string, number>();
  for (const query of queryVectors) {
    for (const { chunkId, score } of findMatches(query, all, limit)) best.set(chunkId, Math.max(score, best.get(chunkId) ?? 0));
  }
  // A follow-up has two wordings, so it may need more chunks.
  const matches = [...best].map(([chunkId, score]) => ({ chunkId, score })).sort((a, b) => b.score - a.score).slice(0, limit + 2 * (queries.length - 1));
  return matches.flatMap(({ chunkId, score }) => {
    const chunk = byId.get(chunkId);
    return chunk ? [{ ...chunk, score }] : [];
  });
}
