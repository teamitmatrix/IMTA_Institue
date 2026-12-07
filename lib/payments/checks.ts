import { z } from "zod";

/** What the vision model returns. null = not visible on the receipt. */
export const extractionSchema = z.object({
  app: z.enum(["JazzCash", "Easypaisa", "Bank"]).nullable(),
  amount: z.number().nullable(),
  currency: z.string().nullable(),
  transaction_id: z.string().nullable(),
  date: z.string().nullable().describe("YYYY-MM-DD"),
  sender_name: z.string().nullable(),
  receiver_name: z.string().nullable(),
  receiver_account_last4: z.string().nullable(),
  looks_edited: z.boolean(),
  confidence: z.number().describe("0 to 1"),
});
export type Extraction = z.infer<typeof extractionSchema>;

export const flagNames = ["AMOUNT_LOW", "WRONG_RECEIVER", "DUPLICATE_TXN", "DUPLICATE_IMAGE", "DATE_MISMATCH", "UNREADABLE"] as const;
export type Flag = (typeof flagNames)[number];
/** Shown in red to the admin. */
export const highRiskFlags: readonly Flag[] = ["DUPLICATE_TXN", "DUPLICATE_IMAGE"];

/** "T-123 456" and "t123456" are the same transaction. Empty becomes null. */
export function normalizeTransactionId(id: string | null): string | null {
  return id?.replace(/[^a-z0-9]/gi, "").toUpperCase() || null;
}

/** Validates the model's JSON and normalizes what the checks compare. */
export function parseExtraction(text: string): Extraction | null {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  const result = extractionSchema.safeParse(json);
  if (!result.success) return null;
  return {
    ...result.data,
    transaction_id: normalizeTransactionId(result.data.transaction_id),
    confidence: Math.min(1, Math.max(0, result.data.confidence)),
  };
}

export interface CheckInput {
  extraction: Extraction | null;
  expectedAmount: number;
  /** ISO timestamps of the application and of its current payment window. */
  createdAt: string;
  submittedAt: string | null;
  receivers: { names: string[]; last4: string[] };
  duplicateTransaction: boolean;
  duplicateImage: boolean;
}

/** One flag per failed check (Build Spec: "Automatic checks"). An admin always decides. */
export function runChecks(input: CheckInput): Flag[] {
  const { extraction: e } = input;
  const flags = new Set<Flag>();
  if (input.duplicateImage) flags.add("DUPLICATE_IMAGE");
  if (!e) {
    flags.add("UNREADABLE");
    return [...flags];
  }

  const hasReceiver = Boolean(e.receiver_name?.trim() || e.receiver_account_last4?.trim());
  if (!(e.confidence >= 0.7) || e.amount === null || !normalizeTransactionId(e.transaction_id) || !e.date || !hasReceiver) {
    flags.add("UNREADABLE");
  }
  if (e.amount !== null && (e.amount < input.expectedAmount || (e.currency ?? "PKR").toUpperCase() !== "PKR")) flags.add("AMOUNT_LOW");
  if (hasReceiver && !receiverMatches(e, input.receivers)) flags.add("WRONG_RECEIVER");
  if (input.duplicateTransaction) flags.add("DUPLICATE_TXN");
  if (e.date && !dateInWindow(e.date, input.createdAt, input.submittedAt ?? input.createdAt)) flags.add("DATE_MISMATCH");
  return flagNames.filter((flag) => flags.has(flag));
}

/** Green badge for the admin. Approval still needs a click. */
export function looksGood(extraction: Extraction | null, flags: readonly string[]): boolean {
  return extraction !== null && flags.length === 0 && extraction.confidence >= 0.9 && !extraction.looks_edited;
}

function receiverMatches(e: Extraction, receivers: CheckInput["receivers"]): boolean {
  const clean = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const name = clean(e.receiver_name ?? "");
  const last4 = (e.receiver_account_last4 ?? "").replace(/\D/g, "").slice(-4);
  return (
    (name !== "" && receivers.names.some((known) => clean(known) === name)) ||
    (last4.length === 4 && receivers.last4.includes(last4))
  );
}

/** Pakistan calendar day of a timestamp (UTC+5, no DST), as days since the epoch. */
const pakistanDay = (iso: string) => Math.floor((Date.parse(iso) + 5 * 3_600_000) / 86_400_000);

/** From the application day to 7 days into the current payment window. */
function dateInWindow(date: string, createdAt: string, submittedAt: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const day = Date.parse(`${date}T00:00:00Z`) / 86_400_000;
  return day >= pakistanDay(createdAt) && day <= pakistanDay(submittedAt) + 7;
}
