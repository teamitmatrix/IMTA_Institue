/**
 * Content model for the IMTA AI Institute site.
 * All business copy lives in /data and is typed here, so UI components
 * never hard-code content (BRD FR-03).
 */

export type CourseSlug =
  | "ai-for-professionals"
  | "ai-for-job-seekers"
  | "ai-for-students"
  | "ai-in-daily-life"
  | "prompt-engineering"
  | "ai-security-and-safety"
  | "ai-automation-and-agents"
  | "ai-for-data-analysis"
  | "ai-for-marketing-and-content"
  | "ai-for-business-leaders";

export type AudienceKey = "professionals" | "students" | "leaders" | "everyone";

/**
 * Format facts. Only what the source states: session count, level,
 * experience and "designed for" are null where the PDF does not give them.
 */
export interface CourseFormat {
  /** e.g. "4 weeks", "1 weekend workshop". */
  duration: string;
  /** Number of live sessions; null where the PDF does not state one (workshops). */
  liveSessions: number | null;
  /** Flagship only: "2 hours each". */
  sessionLength: string | null;
  /** Flagship only: "3 sessions a week". */
  schedule: string | null;
  /** e.g. "Beginner to intermediate"; null where not specified. */
  level: string | null;
  /** AI in Daily Life: "No experience needed". */
  experience: string | null;
  /** AI for Business Leaders: "Managers and executives". */
  designedFor: string | null;
}

export interface Course {
  slug: CourseSlug;
  /** Exact course name from the PDF. */
  name: string;
  /** Category tag from the PDF, rendered uppercase. */
  category: string;
  isFlagship: boolean;
  /** Official description (US English). */
  description: string;
  format: CourseFormat;
  /** Who it's for — taken from the PDF's tags, descriptions and flagship "Who it's for". */
  targetAudience: string[];
  /** The official description broken into outcomes (flagship: from its curriculum). */
  learningObjectives: string[];
  /** Tools named in the source for this course; empty when none are named. */
  tools: string[];
  /** Discovery filter groups (presentation only). */
  audiences: AudienceKey[];
}

export interface CurriculumSession {
  number: number;
  title: string;
  description: string;
}

export interface CurriculumWeek {
  week: number;
  theme: string;
  sessions: CurriculumSession[];
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface NavItem {
  label: string;
  href: string;
}

export interface TitledText {
  title: string;
  description: string;
}

export interface Stat {
  value: string;
  label: string;
}

/** Currencies the site shows fees in, in display order. */
export type Currency = "PKR" | "SAR" | "USD";

/** Next-cohort details. Every field is optional until IMTA confirms it. */
export interface CohortSchedule {
  /** ISO date (YYYY-MM-DD). Setting it switches the course from waitlist to "Reserve your seat". */
  startDate: string | null;
  /** e.g. "Mon, Wed, Fri". */
  sessionDays: string | null;
  /** e.g. "8:00–10:00 pm". */
  sessionTimes: string | null;
  /** IANA zone ("Asia/Karachi" → PKT, "Asia/Riyadh" → AST) or a label as entered ("PKT / AST"). */
  timeZone: string | null;
  /** Language of instruction, e.g. "English" or "English and Urdu". */
  language: string | null;
}

/** Editable per-course config in data/enrollment.ts. */
export interface CourseOfferingConfig {
  /** Fee per currency; null = not set (hidden). */
  fees: Record<Currency, number | null>;
  cohort: CohortSchedule;
}

export interface FeeAmount {
  currency: string;
  amount: number;
}

/** Resolved offering (config + published Supabase cohort row). */
export interface CourseOffering {
  /** Only fees that are set, in display order. Empty = no price shown. */
  fees: FeeAmount[];
  /** Set only while early-bird prices apply. `until` is the last day (ISO date, Pakistan time). */
  earlyBird?: { fees: FeeAmount[]; until: string };
  cohort: CohortSchedule;
  /** True when an upcoming start date is set (Option A); false = waitlist (Option B). */
  isScheduled: boolean;
}

/** Pre-formatted strings for client components (formatted on the server to avoid hydration mismatches). */
export interface OfferingSummary {
  fee: string | null;
  nextCohort: string | null;
}
