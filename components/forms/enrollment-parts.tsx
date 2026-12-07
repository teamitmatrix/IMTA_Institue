"use client";

import type { ComponentProps, ReactNode } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import type { UseFormRegisterReturn } from "react-hook-form";
import { otherCountries, pinnedCountries } from "@/data/countries";
import { dialCodes } from "@/data/dial-codes";
import type { EnrollmentFormData } from "@/lib/data/enrollment-form";
import { formatMoney } from "@/lib/enrollment/money";
import { quotePrice } from "@/lib/enrollment/pricing";
import type { ProgramSlug } from "@/types/enrollment";
import { cn } from "@/lib/utils/cn";
import { Field, controlClasses } from "@/components/forms/field";

/** Link that opens in a new tab, so a half-filled form isn't lost. */
export function NewTabLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} target="_blank" rel="noopener" className="font-semibold underline underline-offset-2 hover:text-brand">
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </Link>
  );
}

/** Program cards with live price and start date. */
export function ProgramPicker({
  programs,
  selected,
  country,
  now,
  register,
  error,
  errorId,
}: {
  programs: EnrollmentFormData["programs"];
  selected: ProgramSlug;
  country: string;
  now: Date;
  register: UseFormRegisterReturn;
  error?: string;
  errorId: string;
}) {
  return (
    <fieldset aria-describedby={error ? errorId : undefined}>
      <legend className="text-sm font-semibold text-ink">Program</legend>
      <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
        {programs.map((program) => {
          const checked = program.slug === selected;
          // Before a country is chosen, show both the Pakistan and international price.
          const quotes = (country ? [country] : ["PK", "US"]).map((code) => quotePrice(program, code, now));
          return (
            <label
              key={program.slug}
              className={cn(
                "flex flex-col rounded-xl border p-4 transition-colors",
                program.isOpen ? "cursor-pointer" : "opacity-60",
                "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand has-[:focus-visible]:ring-offset-2",
                checked ? "border-brand bg-brand-soft" : "border-line-strong bg-surface hover:border-ink",
              )}
            >
              <input type="radio" value={program.slug} disabled={!program.isOpen} className="sr-only" {...register} />
              <span className="font-semibold leading-snug text-ink">{program.name}</span>
              <span className="mt-auto pt-2 text-sm font-semibold text-brand-ink">
                {quotes.map((q) => formatMoney(q.currency, q.amount)).join(" · ")}
                {quotes.some((q) => q.earlyBirdApplied) ? <span className="font-normal"> early bird</span> : null}
              </span>
              <span className="mt-0.5 text-sm text-ink-muted">
                {program.isOpen ? `Starts ${program.startLabel}` : "Enrolment closed"}
              </span>
            </label>
          );
        })}
      </div>
      {error ? (
        <p id={errorId} className="mt-2 text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

export function SelectField({
  id,
  label,
  error,
  children,
  ...props
}: { id: string; label: string; error?: string } & ComponentProps<"select">) {
  return (
    <Field id={id} label={label} error={error}>
      <div className="relative">
        <select id={id} className={`${controlClasses} appearance-none pr-11`} {...props}>
          {children}
        </select>
        <ChevronDown aria-hidden className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" />
      </div>
    </Field>
  );
}

const dialOption = (country: { code: string; name: string }) => (
  <option key={country.code} value={country.code}>
    {`+${dialCodes[country.code]} ${country.name}`}
  </option>
);

/** Country code picker (default +92) and the number. */
export function PhoneField({
  id,
  error,
  codeProps,
  numberProps,
}: {
  id: string;
  error?: string;
  codeProps: UseFormRegisterReturn;
  numberProps: ComponentProps<"input">;
}) {
  return (
    <Field id={id} label="WhatsApp number" error={error} hint="We'll send your confirmation here.">
      <div className="flex gap-2">
        <div className="relative w-32 shrink-0">
          <select aria-label="Country code" className={`${controlClasses} appearance-none truncate px-3 pr-8 text-sm`} {...codeProps}>
            <optgroup label="Most common">{pinnedCountries.map(dialOption)}</optgroup>
            <optgroup label="All countries">{otherCountries.map(dialOption)}</optgroup>
          </select>
          <ChevronDown aria-hidden className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" />
        </div>
        <input id={id} type="tel" inputMode="tel" autoComplete="tel-national" placeholder="300 1234567" className={cn(controlClasses, "min-w-0")} {...numberProps} />
      </div>
    </Field>
  );
}

export function CheckboxField({
  children,
  error,
  errorId,
  ...props
}: { children: ReactNode; error?: string; errorId?: string } & ComponentProps<"input">) {
  return (
    <div>
      <label className="flex cursor-pointer items-start gap-3 text-sm text-ink">
        <input
          type="checkbox"
          className="mt-0.5 size-5 shrink-0 accent-brand"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          {...props}
        />
        <span>{children}</span>
      </label>
      {error ? (
        <p id={errorId} className="mt-1.5 text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
