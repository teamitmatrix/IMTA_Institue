import type { CourseOffering, CourseSlug, FaqItem } from "@/types/content";
import { courses, paidToolsNote } from "@/data/courses";
import { certificateRule, flagship } from "@/data/flagship";
import { cohortCta, pricingDetails } from "@/data/enrollment";
import { formatCohortDate, formatEarlyBird, formatFees, formatSessionSchedule } from "@/lib/utils/enrollment-format";

/** FAQs from the PDF plus the fix list's pricing questions (BRD §J, fix list items 1–2). */
export const faqHeading = "Frequently asked questions";

/** "When are sessions?" — real cohort details once a start date is set, otherwise the waitlist. */
function sessionTimesAnswer(offering: CourseOffering): string {
  const { cohort, isScheduled } = offering;
  if (!isScheduled || !cohort.startDate) {
    return `Sessions are scheduled for each cohort's time zone. Dates and times for the next cohort haven't been announced yet. ${cohortCta.waitlist} and our team will contact you when they're set.`;
  }
  const schedule = formatSessionSchedule(cohort);
  return [
    `The next ${flagship.name} cohort starts ${formatCohortDate(cohort.startDate)}.`,
    schedule ? `Sessions run ${schedule}.` : null,
    cohort.language ? `Classes are taught in ${cohort.language}.` : null,
  ]
    .filter(Boolean)
    .join(" ");
}

/** "How much does it cost?" — only when at least one fee is set. */
function costAnswer(offerings: Record<CourseSlug, CourseOffering>, extraFees: string[]): string | null {
  const priced = courses.filter((course) => offerings[course.slug].fees.length > 0);
  if (priced.length === 0) return null;

  const flagshipFee = formatFees(offerings[flagship.slug].fees);
  const earlyBird = formatEarlyBird(offerings[flagship.slug]);
  const others = priced.filter((course) => course.slug !== flagship.slug);
  const otherFees = [...extraFees, ...others.map((course) => `${course.name}: ${formatFees(offerings[course.slug].fees)}`)];
  const { paymentMethods, instalments } = pricingDetails;

  return [
    flagshipFee ? `${flagship.name} (our flagship program): ${flagshipFee}.` : null,
    earlyBird ? `${earlyBird}.` : null,
    otherFees.length > 0 ? `${otherFees.join("; ")}.` : null,
    paymentMethods.length > 0 ? `Payment methods: ${paymentMethods.join(", ")}.` : null,
    instalments,
  ]
    .filter(Boolean)
    .join(" ");
}

/** FAQ items. `extraFees` are programs outside the catalog, e.g. "Name: PKR 2,499". Pricing and refund entries appear only once their data is set. */
export function getFaqs(offerings: Record<CourseSlug, CourseOffering>, extraFees: string[] = []): FaqItem[] {
  const cost = costAnswer(offerings, extraFees);
  const refund = pricingDetails.refundPolicy;
  const items: (FaqItem | null)[] = [
  {
    question: "Do I need coding or technical skills?",
    answer:
      "No. The program is built for non-technical professionals. If you can use email and a spreadsheet, you can do this course.",
  },
  {
    question: "What if I miss a session?",
    answer: "Every session is recorded, and you can bring questions to the next live class.",
  },
  {
    question: "Which AI tools will I need?",
    answer:
      `Most chat-assistant exercises work on the free versions of popular AI tools. ${paidToolsNote} We'll tell you exactly what to set up before Week 1.`,
  },
  {
    question: "What time are the sessions?",
    answer: sessionTimesAnswer(offerings[flagship.slug]),
  },
  cost ? { question: "How much does it cost?", answer: cost } : null,
  {
    question: "How do I earn the certificate?",
    answer: certificateRule,
  },
  refund ? { question: "What is your refund policy?", answer: refund } : null,
  {
    question: "Do you offer group or company pricing?",
    answer:
      "Yes. Groups and companies can enroll together or book a private program. Contact us for a quote.",
  },
  ];
  return items.filter((item): item is FaqItem => item !== null);
}
