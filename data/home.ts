import type { Stat, TitledText } from "@/types/content";
import { site } from "@/data/site";

/** Homepage copy. The headline is verbatim from the PDF (BRD §E); claims softened per fix list item 8. */
export const hero = {
  eyebrow: "Live AI training · For students, professionals and businesses",
  heading: site.tagline,
  /** The headline split so the closing phrase can be highlighted; together they equal `heading`. */
  headingLead: "Practical AI skills for your career, your studies and ",
  headingAccent: "your daily life.",
  subheading:
    "Live online courses for individuals and private AI for Business training for teams. Learn to build AI workflows, automations and AI agents, taught by people who build AI for real clients.",
  primaryCta: { label: "Explore courses", href: "/#courses" },
  secondaryCta: { label: "Train my team", href: "/for-teams" },
};

export const stats: Stat[] = [
  { value: "10 courses", label: "for every level and goal" },
  { value: "Live", label: "small, hands-on online classes" },
  { value: "No code", label: "needed to start" },
  { value: "Certificate", label: "on completion of the capstone" },
];

export const whyNow = {
  eyebrow: "Why AI skills matter",
  heading: "AI won't replace professionals. Professionals who use AI will replace those who don't.",
  cards: [
    {
      title: "The work is changing",
      description:
        "Learn to cut hours of routine work, such as reports, emails, analysis and research, down to minutes with the right AI workflow.",
    },
    {
      title: "Hiring is changing",
      description:
        "Walk into interviews ready to talk about AI, with a real AI workflow from your own role to show.",
    },
    {
      title: "Tutorials aren't enough",
      description:
        "Random videos teach tools. This program teaches you to apply AI to your actual job, with live guidance and feedback.",
    },
  ] satisfies TitledText[],
};

export const coursesIntro = {
  eyebrow: "Courses for individuals",
  heading: "Find the AI course that fits where you are",
  description:
    "From your first prompt to building AI automations, every course is live, practical and built around real tasks.",
  cta: { label: "Apply for a course", href: "/apply" },
};

export const applyIntro = {
  heading: "Get ahead of AI. Start with the next cohort.",
  /** Shown only while a cohort has a start date (fix list item 2, Option A). */
  scarcityLine: "Seats are limited so every participant gets hands-on attention.",
  description: "Apply and our team will contact you within one business day.",
  /** Enrolment programs (the form gives payment details straight away). */
  enrollDescription: "Choose your program, apply in a few minutes and get your payment details right away.",
  submitLabel: "Submit application",
};
