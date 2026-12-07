import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { FeeAmount } from "@/types/content";
import type { ProgramSlug } from "@/types/enrollment";
import { getPrograms, PROGRAMS_CACHE_TAG } from "@/lib/data/programs";
import { programFees, programsWithoutCourse } from "@/lib/enrollment/display";
import { formatCohortDate, formatEarlyBird, formatFees } from "@/lib/utils/enrollment-format";

export interface ExtraProgram {
  slug: ProgramSlug;
  name: string;
  href: string;
  fees: FeeAmount[];
  earlyBird: string | null;
  starts: string;
  /** For the cost FAQ. */
  feeText: string;
}

/** Prices of enrolment programs that have no course page, for Pricing and the FAQ. */
export async function getExtraPrograms(): Promise<ExtraProgram[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(PROGRAMS_CACHE_TAG);
  const now = new Date();
  return programsWithoutCourse(await getPrograms()).map((program) => {
    const fees = programFees(program, now);
    const earlyBird = formatEarlyBird(fees);
    return {
      slug: program.slug,
      name: program.name,
      href: `/apply?program=${program.slug}`,
      fees: fees.fees,
      earlyBird,
      starts: `Starts ${formatCohortDate(program.startDate)}`,
      feeText: `${program.name}: ${formatFees(fees.fees)}${earlyBird ? ` (${earlyBird})` : ""}`,
    };
  });
}
