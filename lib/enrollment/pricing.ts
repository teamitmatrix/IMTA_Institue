import type { DiscountCode, PriceCurrency, PriceTier, Program, Region } from "@/types/enrollment";

/** Pakistan pays in PKR; everyone else pays by card. */
export function regionFor(countryCode: string): Region {
  return countryCode === "PK" ? "PK" : "INTL";
}

/** SAR for Saudi Arabia when the program has a SAR price; otherwise USD. */
export function currencyFor(program: Program, countryCode: string): PriceCurrency {
  if (regionFor(countryCode) === "PK") return "PKR";
  return countryCode === "SA" && program.prices.INTL.SAR ? "SAR" : "USD";
}

function tierFor(program: Program, currency: PriceCurrency): PriceTier {
  if (currency === "PKR") return program.prices.PK;
  return (currency === "SAR" ? program.prices.INTL.SAR : undefined) ?? program.prices.INTL.USD;
}

export function isEarlyBird(program: Program, now: Date): boolean {
  return program.earlyBirdEndsAt !== null && now.getTime() < Date.parse(program.earlyBirdEndsAt);
}

export interface Quote {
  region: Region;
  currency: PriceCurrency;
  regular: number;
  /** What the applicant pays. Saved on the application and never changed later. */
  amount: number;
  earlyBirdApplied: boolean;
  discountApplied: boolean;
}

/**
 * The price for one applicant. A code applies on top of the current (early-bird
 * or regular) price, can only lower it, and is ignored if it isn't valid here.
 * Usage limits are checked atomically by create_application().
 */
export function quotePrice(program: Program, countryCode: string, now: Date, code: DiscountCode | null = null): Quote {
  const currency = currencyFor(program, countryCode);
  const tier = tierFor(program, currency);
  const early = isEarlyBird(program, now) ? tier.early : undefined;
  const base = early ?? tier.regular;
  const discounted = code ? applyCode(code, program, currency, tier, base, now) : null;

  return {
    region: regionFor(countryCode),
    currency,
    regular: tier.regular,
    amount: discounted ?? base,
    earlyBirdApplied: early !== undefined,
    discountApplied: discounted !== null,
  };
}

function applyCode(
  code: DiscountCode,
  program: Program,
  currency: PriceCurrency,
  tier: PriceTier,
  base: number,
  now: Date,
): number | null {
  if (!code.isActive) return null;
  if (code.expiresAt && now.getTime() >= Date.parse(code.expiresAt)) return null;
  if (code.programSlug && code.programSlug !== program.slug) return null;

  let price: number | undefined;
  if (code.type === "group_price") price = tier.group;
  else if (code.type === "percent" && code.value !== null) price = Math.round(base * (1 - code.value / 100));
  else if (code.type === "amount" && code.value !== null && code.currency === currency) price = base - code.value;

  // A paid application must cost more than zero (free seats are scholarships).
  return price !== undefined && price > 0 && price <= base ? price : null;
}
