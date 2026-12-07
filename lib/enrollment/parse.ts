import { z } from "zod";
import { defaultEnrollmentSettings, type EnrollmentSettings } from "@/data/programs";
import { programSlugs, type Program } from "@/types/enrollment";

/** Validation for rows edited by staff, so a bad edit can never break a page. */

const amount = z.number().positive();
const tier = z.object({ regular: amount, early: amount.optional(), group: amount.optional() });

const programRow = z.object({
  id: z.string(),
  slug: z.enum(programSlugs),
  name: z.string().min(1),
  start_date: z.string(),
  schedule_text: z.string().nullable(),
  seat_limit: z.number().nullable(),
  scholarship_limit: z.number(),
  prices: z.object({ PK: tier, INTL: z.object({ USD: tier, SAR: tier.optional() }) }),
  early_bird_ends_at: z.string().nullable(),
  is_open: z.boolean(),
});

/** Returns null (and logs the reason) when the row is not usable. */
export function parseProgramRow(row: unknown): Program | null {
  const result = programRow.safeParse(row);
  if (!result.success) {
    console.error("[programs] invalid row:", z.prettifyError(result.error));
    return null;
  }
  const r = result.data;
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    startDate: r.start_date,
    scheduleText: r.schedule_text,
    seatLimit: r.seat_limit,
    scholarshipLimit: r.scholarship_limit,
    prices: r.prices,
    earlyBirdEndsAt: r.early_bird_ends_at,
    isOpen: r.is_open,
  };
}

const hours = z.number().positive().max(720);

/** Each setting falls back on its own, so one bad value doesn't reset the rest. */
export function parseEnrollmentSettings(rows: { key: string; value: unknown }[]): EnrollmentSettings {
  const values = new Map(rows.map((row) => [row.key, row.value]));
  const read = <T>(key: string, schema: z.ZodType<T>, fallback: T): T => {
    if (!values.has(key)) return fallback;
    const result = schema.safeParse(values.get(key));
    if (result.success) return result.data;
    console.error(`[settings] invalid value for ${key}, using default`);
    return fallback;
  };
  const d = defaultEnrollmentSettings;
  return {
    paymentReminderHours: read("payment_reminder_hours", hours, d.paymentReminderHours),
    paymentExpiryHours: read("payment_expiry_hours", hours, d.paymentExpiryHours),
    reviewAlertHours: read("review_alert_hours", hours, d.reviewAlertHours),
    // Must start with a dot, so "someedu" style domains can't match.
    studentEmailSuffixes: read(
      "student_email_suffixes",
      z.array(z.string().regex(/^\.[a-z0-9.-]+$/)).min(1),
      d.studentEmailSuffixes,
    ),
  };
}
