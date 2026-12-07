import Link from "next/link";
import { ArrowRight, Bot, Briefcase, Building2, ChevronRight, GraduationCap, Workflow, Zap, type LucideIcon } from "lucide-react";
import { flagship } from "@/data/flagship";
import { offeringPaths, offeringsIntro, skills, type OfferingPathKey } from "@/data/offerings";
import { getCourseOffering } from "@/lib/data/cohort";
import { formatCohortDate } from "@/lib/utils/enrollment-format";
import { cn } from "@/lib/utils/cn";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { IconTile } from "@/components/ui/icon-tile";
import { Section } from "@/components/ui/section";
import { SectionHeading } from "@/components/ui/section-heading";
import { Reveal } from "@/components/interactive/reveal";

/** Icons follow the order of `skills`. */
const skillIcons: LucideIcon[] = [Workflow, Zap, Bot, Building2];

const pathIcons: Record<OfferingPathKey, LucideIcon> = {
  students: GraduationCap,
  professionals: Briefcase,
  business: Building2,
};

/** What IMTA teaches, and an entry path for students, professionals and businesses. */
export async function OfferingsSection() {
  const { cohort, isScheduled } = await getCourseOffering(flagship.slug);
  const flagshipStart = isScheduled && cohort.startDate ? `Next cohort: ${formatCohortDate(cohort.startDate)}` : null;

  return (
    <Section id="offerings" aria-labelledby="offerings-title" className="pb-0 sm:pb-0 lg:pb-0">
      <Reveal>
        <SectionHeading
          id="offerings-title"
          eyebrow={offeringsIntro.eyebrow}
          title={offeringsIntro.heading}
          description={offeringsIntro.description}
          className="max-w-3xl"
        />
      </Reveal>

      <ul className="mt-10 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4" aria-label="What you learn to build">
        {skills.map((skill, i) => (
          <li key={skill.title} className="flex gap-3.5">
            <IconTile icon={skillIcons[i] ?? Workflow} size="sm" />
            <div>
              <p className="font-semibold text-ink">{skill.title}</p>
              <p className="mt-0.5 text-sm leading-relaxed text-ink-muted">{skill.description}</p>
            </div>
          </li>
        ))}
      </ul>

      <ul className="mt-12 grid gap-5 lg:grid-cols-3" aria-label="Choose your path">
        {offeringPaths.map((path, i) => {
          const isBusiness = path.key === "business";
          return (
            <li key={path.key}>
              <Reveal delay={i * 0.06} className="h-full">
                <div
                  className={cn(
                    "flex h-full flex-col rounded-2xl border p-6 sm:p-7",
                    isBusiness ? "border-navy-line bg-navy text-on-navy shadow-lift" : "border-line bg-surface shadow-card",
                  )}
                >
                  <div className="flex items-center justify-between gap-3">
                    <IconTile icon={pathIcons[path.key]} tone={isBusiness ? "navy" : "brand"} />
                    <Badge variant={isBusiness ? "solid" : undefined}>{path.kind}</Badge>
                  </div>
                  <p className={cn("mt-5 text-sm font-semibold", isBusiness ? "text-brand-glow" : "text-brand")}>{path.audience}</p>
                  <h3 className="mt-1 text-xl font-semibold tracking-tight">{path.title}</h3>
                  <p className={cn("mt-2 leading-relaxed", isBusiness ? "text-on-navy-muted" : "text-ink-muted")}>
                    {path.description}
                  </p>
                  {path.key === "professionals" && flagshipStart ? (
                    <p className="mt-3 text-sm font-semibold text-ink">{flagshipStart}</p>
                  ) : null}

                  <ul
                    className={cn(
                      "mb-6 mt-5 flex-1 border-t pt-2 text-sm font-medium",
                      isBusiness ? "border-navy-line" : "border-line",
                    )}
                  >
                    {path.links.map((link) => (
                      <li key={link.label}>
                        <Link
                          href={link.href}
                          className={cn(
                            "flex items-center justify-between gap-3 rounded py-2.5 transition-colors",
                            isBusiness ? "text-on-navy hover:text-brand-glow" : "text-ink hover:text-brand",
                          )}
                        >
                          {link.label}
                          <ChevronRight aria-hidden className="size-4 shrink-0 opacity-60" />
                        </Link>
                      </li>
                    ))}
                  </ul>

                  <ButtonLink
                    href={path.cta.href}
                    variant={isBusiness ? "light" : path.key === "professionals" ? "primary" : "outline"}
                    fullWidth
                  >
                    {path.cta.label}
                    <ArrowRight aria-hidden className="size-4 transition-transform group-hover/button:translate-x-0.5" />
                  </ButtonLink>
                </div>
              </Reveal>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
