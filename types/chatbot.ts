export type KnowledgeCategory =
  | "about" | "courses" | "curriculum" | "pricing" | "dates" | "apply" | "payment"
  | "scholarship" | "teams" | "certificate" | "learning" | "explore" | "privacy" | "support";

/** One self-contained answer. The text alone must make sense to the model. */
export interface KnowledgeChunk {
  id: string;
  category: KnowledgeCategory;
  title: string;
  /** Page a visitor can open to read more. */
  url: string;
  /** Ways people ask for it: English, Roman Urdu and some Urdu. */
  questions: string[];
  text: string;
  /** Holds prices, dates or hold times. Never embedded: read from the database when answering. */
  live: boolean;
}

/** One searchable vector. A chunk has several: its text and each of its questions. */
export interface KnowledgeVector {
  chunkId: string;
  /** SHA-256 of model + input, so unchanged text is not embedded (or paid for) again. */
  hash: string;
  /** Base64 of little-endian float32 values. */
  vector: string;
}
