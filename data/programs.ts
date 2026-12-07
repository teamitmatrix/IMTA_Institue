import type { Program, ProgramSlug } from "@/types/enrollment";
import type { CourseSlug } from "@/types/content";

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * Default enrolment config (Build Spec, "Programs and prices").
 *
 * The database is the source of truth: `programs` and `site_settings` rows
 * override everything here without a deploy (lib/data/programs.ts,
 * lib/data/enrollment-settings.ts). These values are used only when Supabase
 * is not configured or cannot be read, and as the seed for the migration
 * (tests/programs.test.ts fails if the two drift apart).
 * ─────────────────────────────────────────────────────────────────────────────
 */

/** "Until 15 Dec" includes 15 Dec, Pakistan time. */
const EARLY_BIRD_ENDS_AT = "2026-12-16T00:00:00+05:00";

export const defaultPrograms: Record<ProgramSlug, Program> = {
  professionals: {
    slug: "professionals",
    name: "AI for Professionals",
    startDate: "2027-01-11",
    scheduleText: null, // TBC by Ayyan
    seatLimit: null, // TBC by Ayyan
    scholarshipLimit: 0,
    prices: {
      PK: { regular: 19999, early: 14999 },
      INTL: { USD: { regular: 199, early: 149 }, SAR: { regular: 749, early: 549 } },
    },
    earlyBirdEndsAt: EARLY_BIRD_ENDS_AT,
    isOpen: true,
  },
  students: {
    slug: "students",
    name: "AI & Tech Foundations for Students",
    startDate: "2027-01-16",
    scheduleText: null, // TBC by Ayyan
    seatLimit: null, // TBC by Ayyan
    scholarshipLimit: 10, // orphan scholarship: free, Pakistan only
    prices: {
      PK: { regular: 2499, early: 1999, group: 1999 },
      INTL: { USD: { regular: 39 } }, // no early-bird or SAR price in the spec
    },
    earlyBirdEndsAt: EARLY_BIRD_ENDS_AT,
    isOpen: true,
  },
};

/**
 * Catalog course that shows a program's price and start date.
 * "AI & Tech Foundations for Students" is not in the 10-course catalog
 * ("AI for Students" is a different course), so it has no entry yet.
 */
export const courseProgram: Partial<Record<CourseSlug, ProgramSlug>> = {
  "ai-for-professionals": "professionals",
};

export const paymentMethods = {
  PK: [
    { value: "bank", label: "Bank transfer" },
    { value: "jazzcash", label: "JazzCash" },
    { value: "easypaisa", label: "Easypaisa" },
  ],
  INTL: [{ value: "stripe", label: "Debit or credit card (Stripe)" }],
} as const;

export interface EnrollmentSettings {
  /** Hours in `submitted` before the one payment reminder. */
  paymentReminderHours: number;
  /** Hours in `submitted` before the application expires. */
  paymentExpiryHours: number;
  /** Hours in `needs_review` before the admin is alerted. */
  reviewAlertHours: number;
  /** University email endings that skip the student ID upload. */
  studentEmailSuffixes: string[];
}

export const defaultEnrollmentSettings: EnrollmentSettings = {
  paymentReminderHours: 24,
  paymentExpiryHours: 72,
  reviewAlertHours: 12,
  studentEmailSuffixes: [".edu.pk", ".edu"],
};
