import { CalendarClock, CalendarDays, Clock, Gauge, MonitorPlay, Tag, Timer, Video, type LucideIcon } from "lucide-react";
import type { Course, OfferingSummary } from "@/types/content";
import { getCourseCardFacts, type CourseFact } from "@/data/courses";
import { cn } from "@/lib/utils/cn";

type Fact = { key: string; label: string; value: string; icon: LucideIcon };

const factIcons: Record<CourseFact["key"], LucideIcon> = {
  level: Gauge,
  duration: CalendarDays,
  sessions: Video,
  format: MonitorPlay,
};

/** Level, Duration, Live sessions, Format; `detailed` adds the flagship's session length and schedule. */
export function getCourseFacts(course: Course, { detailed = false } = {}): Fact[] {
  const { sessionLength, schedule } = course.format;
  const facts: Fact[] = getCourseCardFacts(course).map((fact) => ({ ...fact, icon: factIcons[fact.key] }));
  if (!detailed) return facts;

  const extra: Fact[] = [];
  if (sessionLength) extra.push({ key: "length", label: "Session length", value: sessionLength, icon: Timer });
  if (schedule) extra.push({ key: "schedule", label: "Schedule", value: schedule, icon: Clock });
  const formatIndex = facts.findIndex((fact) => fact.key === "format");
  return [...facts.slice(0, formatIndex), ...extra, ...facts.slice(formatIndex)];
}

/** Configured cohort start and fee, when set (fix list items 1–2). */
function getOfferingFacts(offering: OfferingSummary | undefined): Fact[] {
  if (!offering) return [];
  const facts: (Fact | null)[] = [
    offering.nextCohort ? { key: "nextCohort", label: "Next cohort", value: offering.nextCohort, icon: CalendarClock } : null,
    offering.fee ? { key: "fee", label: "Fee", value: offering.fee, icon: Tag } : null,
  ];
  return facts.filter((fact): fact is Fact => fact !== null);
}

/** Labeled list of course facts: the same fields in the same order on every card. */
export function CourseFacts({
  course,
  offering,
  className,
}: {
  course: Course;
  /** Pre-formatted fee and start date; omitted where they are not shown. */
  offering?: OfferingSummary;
  className?: string;
}) {
  return (
    <dl className={cn("grid gap-2.5 text-sm", className)}>
      {[...getCourseFacts(course), ...getOfferingFacts(offering)].map(({ key, label, value, icon: Icon }) => (
        <div key={key} className="flex items-start justify-between gap-4">
          <dt className="flex shrink-0 items-center gap-2 text-ink-subtle">
            <Icon aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
            {label}
          </dt>
          <dd className="text-right font-medium text-ink">
            {key === "sessions" ? value.replace(" live sessions", "") : value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
