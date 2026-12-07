import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { programSlugs, type Program } from "@/types/enrollment";
import { getPrograms, PROGRAMS_CACHE_TAG } from "@/lib/data/programs";
import { readEnrollmentSettings } from "@/lib/data/enrollment-settings";
import { formatCohortDate } from "@/lib/utils/enrollment-format";

export interface EnrollmentFormData {
  programs: (Program & { startLabel: string })[];
  studentEmailSuffixes: string[];
  /** When this was rendered: prices use it until the browser's clock takes over. */
  renderedAt: number;
}

/** Everything the enrolment form needs to render statically. Submissions re-read live data. */
export async function getEnrollmentFormData(): Promise<EnrollmentFormData> {
  "use cache";
  cacheLife("hours");
  cacheTag(PROGRAMS_CACHE_TAG);

  const [programs, settings] = await Promise.all([getPrograms(), readEnrollmentSettings()]);
  return {
    programs: programSlugs.map((slug) => ({ ...programs[slug], startLabel: formatCohortDate(programs[slug].startDate) })),
    studentEmailSuffixes: settings.studentEmailSuffixes,
    renderedAt: Date.now(),
  };
}
