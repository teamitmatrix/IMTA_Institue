import { createHash } from "node:crypto";
import type { KnowledgeChunk, KnowledgeVector } from "@/types/chatbot";

export const EMBEDDING_MODEL = "text-embedding-3-large";
/** Shortened vectors: far smaller file, plenty for this many chunks. */
export const EMBEDDING_DIMENSIONS = 512;

export interface EmbeddingInput {
  chunkId: string;
  input: string;
  hash: string;
}

const hashOf = (input: string) => createHash("sha256").update(`${EMBEDDING_MODEL}:${EMBEDDING_DIMENSIONS}:${input}`).digest("hex");

/** Title + text once, and every question. Live text is left out, so a price change never needs new embeddings. */
export function embeddingInputs(chunks: KnowledgeChunk[]): EmbeddingInput[] {
  return chunks.flatMap((chunk) =>
    [chunk.live ? chunk.title : `${chunk.title}\n${chunk.text}`, ...chunk.questions].map((input) => ({ chunkId: chunk.id, input, hash: hashOf(input) })),
  );
}

export const encodeVector = (values: number[]) => Buffer.from(Float32Array.from(values).buffer).toString("base64");
export function decodeVector(text: string): Float32Array {
  const bytes = Buffer.from(text, "base64");
  return new Float32Array(Uint8Array.from(bytes).buffer);
}

/** OpenAI embeddings over plain fetch. Public website text at build time; the visitor's question when chatting. */
export async function embed(inputs: string[], apiKey: string): Promise<number[][]> {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch("https://api.openai.com/v1/embeddings", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: EMBEDDING_MODEL, dimensions: EMBEDDING_DIMENSIONS, input: inputs }),
      signal: AbortSignal.timeout(30_000),
    });
    if (response.ok) {
      const { data } = (await response.json()) as { data: { index: number; embedding: number[] }[] };
      if (data.length !== inputs.length) throw new Error("OpenAI returned a different number of embeddings.");
      return data.sort((a, b) => a.index - b.index).map((d) => d.embedding);
    }
    const body = await response.json().catch(() => null);
    const code = body?.error?.code ?? response.status;
    const retry = (response.status === 429 && code !== "insufficient_quota") || response.status >= 500;
    if (!retry || attempt === 4) throw new Error(`OpenAI embeddings failed: ${code}`);
    await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
  }
}

export interface Match {
  chunkId: string;
  score: number;
}

/** Best chunks for a question: each chunk scores as its closest vector. OpenAI vectors have length 1, so dot = cosine. */
export function findMatches(query: ArrayLike<number>, vectors: { chunkId: string; values: Float32Array }[], limit = 5, minScore = 0): Match[] {
  const best = new Map<string, number>();
  for (const { chunkId, values } of vectors) {
    if (values.length !== query.length) throw new Error("Embedding sizes differ. Run `npm run chatbot:embed`.");
    let score = 0;
    for (let i = 0; i < values.length; i++) score += values[i] * query[i];
    if (score > (best.get(chunkId) ?? -1)) best.set(chunkId, score);
  }
  return [...best].map(([chunkId, score]) => ({ chunkId, score })).filter((m) => m.score >= minScore).sort((a, b) => b.score - a.score).slice(0, limit);
}

export function decodeAll(vectors: KnowledgeVector[]) {
  return vectors.map((v) => ({ chunkId: v.chunkId, values: decodeVector(v.vector) }));
}
