import type { CohortSchedule, CourseOffering, FeeAmount, OfferingSummary } from "@/types/content";

/**
 * Formatting for fees and cohort details. Call on the server and pass the
 * strings to client components: Intl output can differ between server and
 * browser ICU data, which would break hydration.
 */

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

/** "2027-01-12" → "January 12, 2027". */
export function formatCohortDate(isoDate: string): string {
  return dateFormatter.format(new Date(`${isoDate}T00:00:00Z`));
}

/** Labels for IMTA's main markets; Intl has no "PKT"/"AST" short names in en-US. */
const zoneLabels: Record<string, string> = {
  "Asia/Karachi": "PKT",
  "Asia/Riyadh": "AST",
};

/**
 * Time-zone label. "Asia/Karachi" → PKT, "Asia/Riyadh" → AST; other IANA
 * zones get the generic short name ("America/New_York" → ET); anything else
 * (e.g. "PKT / AST") is shown as entered.
 */
export function formatTimeZone(timeZone: string, onDate?: string | null): string {
  if (zoneLabels[timeZone]) return zoneLabels[timeZone];
  try {
    const date = onDate ? new Date(`${onDate}T12:00:00Z`) : new Date(Date.UTC(2026, 0, 15));
    const part = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "shortGeneric" })
      .formatToParts(date)
      .find((p) => p.type === "timeZoneName")?.value;
    return part ?? timeZone;
  } catch {
    return timeZone; // not an IANA zone — keep what staff entered
  }
}

/** "Mon, Wed, Fri · 8:00–10:00 pm PKT", or null when neither days nor times are set. */
export function formatSessionSchedule(cohort: CohortSchedule): string | null {
  const times = cohort.sessionTimes
    ? [cohort.sessionTimes, cohort.timeZone ? formatTimeZone(cohort.timeZone, cohort.startDate) : null]
        .filter(Boolean)
        .join(" ")
    : null;
  const parts = [cohort.sessionDays, times].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(" · ") : null;
}

/** "PKR 25,000" / "USD 300" — currency codes keep the three currencies consistent. */
export function formatFee({ currency, amount }: FeeAmount): string {
  const digits = Number.isInteger(amount) ? 0 : 2;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    currencyDisplay: "code",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
    .format(amount)
    .replace(/ /g, " ");
}

/** "PKR 25,000 · SAR 1,200 · USD 300", or null when no fee is set. */
export function formatFees(fees: FeeAmount[]): string | null {
  return fees.length > 0 ? fees.map(formatFee).join(" · ") : null;
}

/** "Early bird until December 15, 2026: PKR 14,999 · USD 149", or null when it doesn't apply. */
export function formatEarlyBird({ earlyBird }: Pick<CourseOffering, "earlyBird">): string | null {
  return earlyBird ? `Early bird until ${formatCohortDate(earlyBird.until)}: ${formatFees(earlyBird.fees)}` : null;
}

/** Strings a course card needs. */
export function summarizeOffering(offering: CourseOffering): OfferingSummary {
  return {
    fee: formatFees(offering.fees),
    nextCohort:
      offering.isScheduled && offering.cohort.startDate ? formatCohortDate(offering.cohort.startDate) : null,
  };
}

export function summarizeOfferings<K extends string>(offerings: Record<K, CourseOffering>): Record<K, OfferingSummary> {
  return Object.fromEntries(
    Object.entries<CourseOffering>(offerings).map(([slug, offering]) => [slug, summarizeOffering(offering)]),
  ) as Record<K, OfferingSummary>;
}
