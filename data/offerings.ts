/**
 * "What we offer" section: what IMTA teaches, and one entry path each for
 * students, working professionals and businesses. Facts come from the course
 * catalog and data/teams.ts; nothing here adds a new course or promise.
 */
export const offeringsIntro = {
  eyebrow: "What we offer",
  heading: "Learn AI on your own, or train your whole team",
  description:
    "IMTA AI Institute runs live courses for individuals and private AI for Business training for companies. Everything is hands-on and built around real tasks.",
};

/** What people learn to build. */
export const skills = [
  { title: "AI workflows", description: "Use AI for writing, research, data and your daily tasks" },
  { title: "No-code automations", description: "Connect your tools with Zapier, Make or n8n" },
  { title: "AI assistants and agents", description: "Build custom assistants and use agents responsibly" },
  { title: "AI for Business", description: "Leadership workshops, team training and adoption support" },
] as const;

export type OfferingPathKey = "students" | "professionals" | "business";

export interface OfferingPath {
  key: OfferingPathKey;
  /** Who it is for. */
  audience: string;
  /** How they take part. */
  kind: string;
  title: string;
  description: string;
  links: { label: string; href: string }[];
  cta: { label: string; href: string };
}

export const offeringPaths: OfferingPath[] = [
  {
    key: "students",
    audience: "Students & job seekers",
    kind: "Individual courses",
    title: "Study smarter, prepare for work",
    description: "Use AI honestly for research, notes, exam prep and projects, and prepare for interviews.",
    links: [
      { label: "AI & Tech Foundations for Students", href: "/apply?program=students" },
      { label: "AI for Students", href: "/courses/ai-for-students" },
      { label: "AI for Job Seekers: Interview Prep", href: "/courses/ai-for-job-seekers" },
    ],
    cta: { label: "Apply as a student", href: "/apply?program=students" },
  },
  {
    key: "professionals",
    audience: "Working professionals",
    kind: "Individual courses",
    title: "Build AI into your own job",
    description: "Our flagship live program, plus focused courses in automation, data and marketing.",
    links: [
      { label: "AI for Professionals (flagship)", href: "/flagship" },
      { label: "AI Automation & Agents", href: "/courses/ai-automation-and-agents" },
      { label: "AI for Data Analysis", href: "/courses/ai-for-data-analysis" },
    ],
    cta: { label: "See the flagship program", href: "/flagship" },
  },
  {
    key: "business",
    audience: "Businesses & teams",
    kind: "Private training",
    title: "AI for Business",
    description: "Private programs built around your company's tools, data policies and daily work, online or on-site.",
    links: [
      { label: "Leadership AI workshops", href: "/for-teams" },
      { label: "Team upskilling programs", href: "/for-teams" },
      { label: "AI adoption support", href: "/for-teams" },
    ],
    cta: { label: "Talk to us about team training", href: "/for-teams#inquiry" },
  },
];

/** Shown under the course catalog, so companies don't browse individual courses by mistake. */
export const businessCallout = {
  title: "Training a team instead?",
  description: "These courses are for individuals. For companies, we run private AI for Business programs, online or on-site.",
  cta: { label: "See AI for Business", href: "/for-teams" },
};
