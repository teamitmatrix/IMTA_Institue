import type { CourseOffering } from "@/types/content";
import { nextCohortFallback } from "@/data/enrollment";
import { formatCohortDate, formatFees, formatSessionSchedule } from "@/lib/utils/enrollment-format";

/** AI for Professionals flagship program, verbatim from the PDF (BRD §G). */
export const flagship = {
  slug: "ai-for-professionals",
  eyebrow: "Flagship program",
  name: "AI for Professionals",
  paragraphs: [
    "A 4-week live cohort that takes you from AI basics to building your own AI workflows — finishing with a capstone project based on your real job and dedicated AI interview preparation.",
    "Bring your actual work tasks. Every session is hands-on, and you leave with templates, prompts and automations you keep using.",
  ],
  formatTitle: "Program format",
  whoItsFor: {
    title: "Who it's for",
    items: [
      "Professionals in operations, finance, marketing, HR, sales and admin",
      "Managers who want their teams working faster with AI",
      "Job seekers who want AI skills that stand out in interviews",
      "Anyone worried about AI and their job, who would rather get ahead of it",
    ],
  },
  whatYouGet: {
    title: "What you get",
    items: [
      "24 hours of live, hands-on sessions with recordings",
      "A prompt library and templates for everyday work",
      "Help applying AI to your own job tasks",
      "AI interview preparation and mock interviews",
      "An IMTA AI Institute certificate of completion",
    ],
  },
} as const;

/** Certificate rules from the Build Spec (A17). */
export const certificateRule =
  "Attend at least 75% of the live sessions and submit your capstone. Your certificate carries your name, a unique ID and a link anyone can use to verify it, and you can add it to LinkedIn.";

/**
 * Program format rows. "Next cohort" shows the date or the fallback; session
 * times, language and fee rows appear only once they are set (fix list items 1–2).
 */
export function getFlagshipFormat(offering: CourseOffering): { label: string; value: string }[] {
  const { cohort, isScheduled } = offering;
  const rows = [
    { label: "Duration", value: "4 weeks" },
    { label: "Sessions", value: "12 live sessions · 2 hours each" },
    { label: "Schedule", value: "3 sessions a week" },
    { label: "Mode", value: "Live online, small cohort" },
    {
      label: "Next cohort",
      value: isScheduled && cohort.startDate ? formatCohortDate(cohort.startDate) : nextCohortFallback,
    },
  ];

  if (isScheduled) {
    const sessionSchedule = formatSessionSchedule(cohort);
    if (sessionSchedule) rows.push({ label: "Session times", value: sessionSchedule });
    if (cohort.language) rows.push({ label: "Language", value: cohort.language });
  }

  const fee = formatFees(offering.fees);
  if (fee) rows.push({ label: "Fee", value: fee });
  if (offering.earlyBird) {
    const { fees, until } = offering.earlyBird;
    rows.push({ label: "Early bird", value: `${formatFees(fees)}, until ${formatCohortDate(until)}` });
  }

  return rows;
}
