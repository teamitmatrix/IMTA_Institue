import Link from "next/link";
import { CreditCard, RotateCcw, Wallet, type LucideIcon } from "lucide-react";
import { courses } from "@/data/courses";
import { pricingDetails } from "@/data/enrollment";
import { getCourseOfferings } from "@/lib/data/cohort";
import { getExtraPrograms } from "@/lib/data/extra-programs";
import { formatEarlyBird, formatFee } from "@/lib/utils/enrollment-format";
import { Badge } from "@/components/ui/badge";
import { Section } from "@/components/ui/section";
import { SectionHeading } from "@/components/ui/section-heading";
import { Reveal } from "@/components/interactive/reveal";

/**
 * Pricing (fix list item 1). Renders nothing until at least one fee is set in
 * data/enrollment.ts (or a published Supabase cohort row); each detail block
 * (payment methods, instalments, refund policy) appears only once it is set.
 */
export async function PricingSection() {
  const [offerings, extra] = await Promise.all([getCourseOfferings(), getExtraPrograms()]);
  const priced = courses
    .filter((course) => offerings[course.slug].fees.length > 0)
    .sort((a, b) => Number(b.isFlagship) - Number(a.isFlagship));
  if (priced.length === 0 && extra.length === 0) return null;

  const { paymentMethods, instalments, refundPolicy } = pricingDetails;
  const details: { title: string; icon: LucideIcon; body: string | string[] }[] = [];
  if (paymentMethods.length > 0) details.push({ title: "Payment methods", icon: CreditCard, body: paymentMethods });
  if (instalments) details.push({ title: "Instalments", icon: Wallet, body: instalments });
  if (refundPolicy) details.push({ title: "Refund policy", icon: RotateCcw, body: refundPolicy });

  return (
    <Section id="pricing" aria-labelledby="pricing-title">
      <Reveal>
        <SectionHeading id="pricing-title" eyebrow="Pricing" title="Course fees" />
      </Reveal>

      <div className="mt-12 grid gap-8 lg:grid-cols-12 lg:gap-12">
        <div className={details.length > 0 ? "lg:col-span-7" : "lg:col-span-12"}>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
            {priced.map((course) => (
              <li
                key={course.slug}
                className="flex flex-col gap-2 px-6 py-5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-6 sm:px-7"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={course.isFlagship ? "/flagship" : `/courses/${course.slug}`}
                    className="font-semibold text-ink transition-colors hover:text-brand"
                  >
                    {course.name}
                  </Link>
                  {course.isFlagship ? <Badge variant="solid">Flagship</Badge> : null}
                </div>
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-ink sm:justify-end" aria-label={`${course.name} fees`}>
                  {offerings[course.slug].fees.map((fee) => (
                    <li key={fee.currency}>{formatFee(fee)}</li>
                  ))}
                </ul>
                {offerings[course.slug].earlyBird ? (
                  <p className="w-full text-sm font-semibold text-brand sm:text-right">
                    {formatEarlyBird(offerings[course.slug])}
                  </p>
                ) : null}
              </li>
            ))}
            {extra.map((program) => (
              <li
                key={program.slug}
                className="flex flex-col gap-2 px-6 py-5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-6 sm:px-7"
              >
                <div>
                  <Link href={program.href} className="font-semibold text-ink transition-colors hover:text-brand">
                    {program.name}
                  </Link>
                  <p className="text-sm text-ink-subtle">{program.starts}</p>
                </div>
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-ink sm:justify-end" aria-label={`${program.name} fees`}>
                  {program.fees.map((fee) => (
                    <li key={fee.currency}>{formatFee(fee)}</li>
                  ))}
                </ul>
                {program.earlyBird ? <p className="w-full text-sm font-semibold text-brand sm:text-right">{program.earlyBird}</p> : null}
              </li>
            ))}
          </ul>
        </div>

        {details.length > 0 ? (
          <div className="space-y-4 lg:col-span-5">
            {details.map(({ title, icon: Icon, body }) => (
              <div key={title} className="rounded-2xl border border-line bg-surface p-6 shadow-card">
                <h3 className="flex items-center gap-2.5 font-semibold text-ink">
                  <Icon aria-hidden className="size-4 text-brand" strokeWidth={1.75} />
                  {title}
                </h3>
                {Array.isArray(body) ? (
                  <ul className="mt-3 list-disc space-y-1 pl-5 text-sm leading-relaxed text-ink-muted">
                    {body.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm leading-relaxed text-ink-muted">{body}</p>
                )}
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </Section>
  );
}
