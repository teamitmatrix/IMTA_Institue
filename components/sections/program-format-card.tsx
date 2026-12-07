import { AlarmClock, CalendarClock, CalendarDays, Clock, Languages, MonitorPlay, Tag, Timer, type LucideIcon } from "lucide-react";
import { flagship, getFlagshipFormat } from "@/data/flagship";
import { cohortCta } from "@/data/enrollment";
import { applyHrefFor } from "@/data/navigation";
import { getCourseOffering } from "@/lib/data/cohort";
import { ButtonLink } from "@/components/ui/button";

const rowIcons: Record<string, LucideIcon> = {
  Duration: CalendarDays,
  Sessions: Timer,
  Schedule: Clock,
  Mode: MonitorPlay,
  "Next cohort": CalendarClock,
  "Session times": AlarmClock,
  Language: Languages,
  Fee: Tag,
  "Early bird": Tag,
};

/** Dark "Program format" card (BRD §G). Cohort and fee rows come from data/enrollment.ts / Supabase. */
export async function ProgramFormatCard({ titleAs: Title = "h3" }: { titleAs?: "h2" | "h3" }) {
  const offering = await getCourseOffering(flagship.slug);
  const rows = getFlagshipFormat(offering);

  return (
    <div className="relative overflow-hidden rounded-2xl bg-navy p-7 text-on-navy shadow-lift sm:p-8">
      <div aria-hidden className="bg-grid-navy mask-fade-b absolute inset-0 opacity-60" />
      <div
        aria-hidden
        className="absolute -right-24 -top-24 size-72 rounded-full bg-[radial-gradient(closest-side,rgb(46_91_255/0.45),transparent)]"
      />

      <div className="relative">
        <Title className="text-lg font-semibold">{flagship.formatTitle}</Title>
        <dl className="mt-5 divide-y divide-navy-line">
          {rows.map((row) => {
            const Icon = rowIcons[row.label] ?? CalendarDays;
            return (
              <div key={row.label} className="flex items-center justify-between gap-4 py-3.5">
                <dt className="flex shrink-0 items-center gap-2.5 text-sm text-on-navy-muted">
                  <Icon aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
                  {row.label}
                </dt>
                <dd className="text-right text-sm font-semibold">{row.value}</dd>
              </div>
            );
          })}
        </dl>
        <ButtonLink href={applyHrefFor(flagship.slug)} variant="light" size="lg" fullWidth className="mt-6">
          {offering.isScheduled ? cohortCta.scheduled : cohortCta.waitlist}
        </ButtonLink>
      </div>
    </div>
  );
}
