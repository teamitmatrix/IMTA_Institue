import type { CourseOfferingConfig, CourseSlug, Currency } from "@/types/content";

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * Fees, cohort dates and payment terms — FILL IN when IMTA confirms them.
 *
 * Everything starts empty (null / []) on purpose: the site never shows a
 * made-up price or date. As soon as a value is set it appears automatically:
 *
 * - Any fee set          → Pricing section on the homepage, fee on the course
 *                          card / course page / Flagship, "How much does it cost?" FAQ.
 * - cohort.startDate set → that course switches from "Join the waitlist" to
 *                          "Reserve your seat" and shows its date, days, times,
 *                          time zone and language. A past date switches it back.
 * - refundPolicy set     → refund block in Pricing + "What is your refund policy?" FAQ.
 *
 * EXCEPTION: "ai-for-professionals" takes its price and start date from its
 * enrolment program (data/programs.ts and the Supabase `programs` table), so
 * its fees and startDate stay null here.
 *
 * A published row in the Supabase `cohort_information` table overrides
 * start date, session times, time zone and (for its currency) the fee.
 * ─────────────────────────────────────────────────────────────────────────────
 */

/** Display order for fees. */
export const currencies: readonly Currency[] = ["PKR", "SAR", "USD"];

export const courseOfferings: Record<CourseSlug, CourseOfferingConfig> = {
  "ai-for-professionals": {
    fees: { PKR: null, SAR: null, USD: null },
    cohort: { startDate: null, sessionDays: null, sessionTimes: null, timeZone: null, language: null },
  },
  "ai-for-job-seekers": {
    fees: { PKR: null, SAR: null, USD: null },
    cohort: { startDate: null, sessionDays: null, sessionTimes: null, timeZone: null, language: null },
  },
  "ai-for-students": {
    fees: { PKR: null, SAR: null, USD: null },
    cohort: { startDate: null, sessionDays: null, sessionTimes: null, timeZone: null, language: null },
  },
  "ai-in-daily-life": {
    fees: { PKR: null, SAR: null, USD: null },
    cohort: { startDate: null, sessionDays: null, sessionTimes: null, timeZone: null, language: null },
  },
  "prompt-engineering": {
    fees: { PKR: null, SAR: null, USD: null },
    cohort: { startDate: null, sessionDays: null, sessionTimes: null, timeZone: null, language: null },
  },
  "ai-security-and-safety": {
    fees: { PKR: null, SAR: null, USD: null },
    cohort: { startDate: null, sessionDays: null, sessionTimes: null, timeZone: null, language: null },
  },
  "ai-automation-and-agents": {
    fees: { PKR: null, SAR: null, USD: null },
    cohort: { startDate: null, sessionDays: null, sessionTimes: null, timeZone: null, language: null },
  },
  "ai-for-data-analysis": {
    fees: { PKR: null, SAR: null, USD: null },
    cohort: { startDate: null, sessionDays: null, sessionTimes: null, timeZone: null, language: null },
  },
  "ai-for-marketing-and-content": {
    fees: { PKR: null, SAR: null, USD: null },
    cohort: { startDate: null, sessionDays: null, sessionTimes: null, timeZone: null, language: null },
  },
  "ai-for-business-leaders": {
    fees: { PKR: null, SAR: null, USD: null },
    cohort: { startDate: null, sessionDays: null, sessionTimes: null, timeZone: null, language: null },
  },
};

export interface PricingDetails {
  /** e.g. ["Bank transfer", "Debit or credit card"]. Empty = hidden. */
  paymentMethods: string[];
  /** One or two sentences on instalments, written as they should appear. null = hidden. */
  instalments: string | null;
  /** The refund terms, written as they should appear. null = hidden. */
  refundPolicy: string | null;
}

export const pricingDetails: PricingDetails = {
  paymentMethods: ["Bank transfer, JazzCash or Easypaisa (Pakistan)", "Debit or credit card (international)"],
  instalments: null,
  refundPolicy: null,
};

/** Shown where a date would be, until one is set. */
export const nextCohortFallback = "Announced soon";

/** CTA labels for the two cohort states (fix list item 2). */
export const cohortCta = {
  scheduled: "Reserve your seat",
  waitlist: "Join the waitlist",
} as const;
