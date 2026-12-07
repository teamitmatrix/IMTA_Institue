import type { FeeAmount } from "@/types/content";
import { courseProgram } from "@/data/programs";
import type { PriceTier, Program, ProgramSlug } from "@/types/enrollment";
import { isEarlyBird } from "@/lib/enrollment/pricing";

/** Fees a course page shows: regular prices, plus early-bird prices while they apply. */
export function programFees(
  program: Program,
  now: Date,
): { fees: FeeAmount[]; earlyBird?: { fees: FeeAmount[]; until: string } } {
  const { PK, INTL } = program.prices;
  const tiers: [string, PriceTier][] = [["PKR", PK]];
  if (INTL.SAR) tiers.push(["SAR", INTL.SAR]);
  tiers.push(["USD", INTL.USD]);

  const fees = tiers.map(([currency, tier]) => ({ currency, amount: tier.regular }));
  const early = tiers.flatMap(([currency, tier]) => (tier.early === undefined ? [] : [{ currency, amount: tier.early }]));
  if (early.length === 0 || !program.earlyBirdEndsAt || !isEarlyBird(program, now)) return { fees };
  return { fees, earlyBird: { fees: early, until: lastDayInPakistan(program.earlyBirdEndsAt) } };
}

/** Enrolment programs that have no page in the course catalog (they apply straight from the form). */
export function programsWithoutCourse(programs: Record<ProgramSlug, Program>): Program[] {
  const listed = Object.values(courseProgram);
  return Object.values(programs).filter((program) => program.isOpen && !listed.includes(program.slug));
}

/** The deadline is exclusive, so the last day is the one just before it. UTC+5, no DST. */
export function lastDayInPakistan(endsAt: string): string {
  return new Date(Date.parse(endsAt) - 1 + 5 * 3_600_000).toISOString().slice(0, 10);
}
