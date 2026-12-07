/** Enrolment domain types (Build Spec M2–M3). Values match the Postgres enums. */

export const programSlugs = ["professionals", "students"] as const;
export type ProgramSlug = (typeof programSlugs)[number];

export type Region = "PK" | "INTL";
export type PriceCurrency = "PKR" | "USD" | "SAR";
export type PaymentMethod = "bank" | "jazzcash" | "easypaisa" | "stripe" | "none";

export const applicationStatuses = [
  "submitted",
  "payment_submitted",
  "needs_review",
  "info_requested",
  "paid",
  "scholarship_review",
  "confirmed",
  "rejected",
  "waitlisted",
  "expired",
  "cancelled",
  "refunded",
] as const;
export type ApplicationStatus = (typeof applicationStatuses)[number];

/** `early` and `group` are optional: a missing value means that price does not exist. */
export type PriceTier = { regular: number; early?: number; group?: number };

export type ProgramPrices = {
  PK: PriceTier;
  INTL: { USD: PriceTier; SAR?: PriceTier };
};

export interface Program {
  /** Database id; missing on the data/programs.ts defaults. */
  id?: string;
  slug: ProgramSlug;
  name: string;
  /** ISO date. */
  startDate: string;
  /** e.g. "Mon, Wed, Fri · 8–10 pm PKT". null = not confirmed yet. */
  scheduleText: string | null;
  /** null = not set, so no limit is enforced. */
  seatLimit: number | null;
  scholarshipLimit: number;
  prices: ProgramPrices;
  /** Exclusive ISO timestamp: early-bird prices apply strictly before it. */
  earlyBirdEndsAt: string | null;
  isOpen: boolean;
}

export interface DiscountCode {
  code: string;
  kind: "group" | "referral";
  /** null = any program. */
  programSlug: ProgramSlug | null;
  type: "group_price" | "percent" | "amount";
  value: number | null;
  currency: PriceCurrency | null;
  expiresAt: string | null;
  isActive: boolean;
}
