import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { CourseOffering, CourseSlug, FeeAmount } from "@/types/content";
import { courses } from "@/data/courses";
import { courseOfferings, currencies } from "@/data/enrollment";
import { courseProgram } from "@/data/programs";
import { isSupabaseConfigured } from "@/lib/env/public";
import { createPublicClient } from "@/lib/supabase/public";
import { getPrograms } from "@/lib/data/programs";
import { programFees } from "@/lib/enrollment/display";

type PublishedCohortRow = {
  course_slug: string;
  start_date: string | null;
  session_times: string | null;
  time_zone: string | null;
  fee_amount: number | null;
  fee_currency: string;
};

/**
 * Published, upcoming (or undated) cohort rows, earliest start first.
 * Returns [] when Supabase isn't configured or the read fails, so the site
 * falls back to data/enrollment.ts instead of breaking.
 */
async function readPublishedCohorts(today: string): Promise<PublishedCohortRow[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const { data, error } = await createPublicClient()
      .from("cohort_information")
      .select("course_slug, start_date, session_times, time_zone, fee_amount, fee_currency")
      .eq("is_published", true)
      .or(`start_date.is.null,start_date.gte.${today}`)
      .order("start_date", { ascending: true, nullsFirst: false });
    if (error) {
      console.error("[cohort] read failed, using config:", error.message);
      return [];
    }
    return data ?? [];
  } catch (error) {
    console.error("[cohort] unexpected error, using config:", error instanceof Error ? error.message : error);
    return [];
  }
}

/** Config fees plus the cohort row's fee (which wins for its currency), in display order. */
function mergeFees(configFees: Record<string, number | null>, row: PublishedCohortRow | undefined): FeeAmount[] {
  const byCurrency = new Map<string, number>();
  for (const [currency, amount] of Object.entries(configFees)) {
    if (amount !== null) byCurrency.set(currency, amount);
  }
  if (row && row.fee_amount !== null) byCurrency.set(row.fee_currency, Number(row.fee_amount));

  const rank = (currency: string) => {
    const i = (currencies as readonly string[]).indexOf(currency);
    return i === -1 ? currencies.length : i;
  };
  return [...byCurrency.entries()]
    .map(([currency, amount]) => ({ currency, amount }))
    .sort((a, b) => rank(a.currency) - rank(b.currency) || a.currency.localeCompare(b.currency));
}

/**
 * Fees and next-cohort details for every course.
 *
 * - Cached for an hour (pages stay static; `revalidateTag("cohorts")` refreshes sooner).
 * - Reads with the publishable key; RLS only exposes published rows.
 * - A course linked to an enrolment program (data/programs.ts) takes its price and
 *   start date from it, so the site and the application always agree.
 * - Missing values stay null — nothing is invented. A start date in the past
 *   is dropped, which puts the course back in waitlist mode.
 */
export async function getCourseOfferings(): Promise<Record<CourseSlug, CourseOffering>> {
  "use cache";
  cacheLife("hours");
  cacheTag("cohorts");

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const [rows, programs] = await Promise.all([readPublishedCohorts(today), getPrograms()]);

  return Object.fromEntries(
    courses.map((course) => {
      const config = courseOfferings[course.slug];
      const row = rows.find((r) => r.course_slug === course.slug);
      const programSlug = courseProgram[course.slug];
      const program = programSlug ? programs[programSlug] : null;
      const startDate = program?.startDate ?? row?.start_date ?? config.cohort.startDate;
      const isClosed = program !== null && !program.isOpen;
      const upcomingStart = startDate && startDate >= today && !isClosed ? startDate : null;

      const offering: CourseOffering = {
        ...(program ? programFees(program, now) : { fees: mergeFees(config.fees, row) }),
        cohort: {
          startDate: upcomingStart,
          sessionDays: program?.scheduleText ?? config.cohort.sessionDays,
          // A program's schedule text already includes its times.
          sessionTimes: program?.scheduleText ? null : (row?.session_times ?? config.cohort.sessionTimes),
          timeZone: row?.time_zone ?? config.cohort.timeZone,
          language: config.cohort.language,
        },
        isScheduled: upcomingStart !== null,
      };
      return [course.slug, offering];
    }),
  ) as Record<CourseSlug, CourseOffering>;
}

export async function getCourseOffering(slug: CourseSlug): Promise<CourseOffering> {
  return (await getCourseOfferings())[slug];
}
