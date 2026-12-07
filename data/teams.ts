import type { TitledText } from "@/types/content";

/** Corporate training section, from the PDF (BRD §I). */
export const forCompanies = {
  eyebrow: "AI for Business · For companies",
  heading: "Train your whole team on AI",
  description:
    "Private programs and workshops built around your company's tools, data policies and daily work, from one-day leadership workshops to multi-week team programs. Delivered online or on-site.",
  offers: [
    { title: "Leadership AI workshops", description: "AI strategy and adoption for decision-makers" },
    { title: "Team upskilling programs", description: "Role-specific training for every department" },
    { title: "AI adoption support", description: "Training, then IMTA builds the AI systems your team needs" },
  ] satisfies TitledText[],
  cta: {
    label: "Talk to us about team training",
    href: "/for-teams#inquiry",
  },
  inquiry: {
    eyebrow: "Team training request",
    title: "Tell us about your team",
    description:
      "Share a few details and our team will contact you within one business day to discuss a private program for your company.",
  },
};

export interface CaseStudy {
  /** true only once the client has agreed to be named. */
  approved: boolean;
  client: string;
  problem: string;
  program: string;
  result: string;
}

export interface ClientLogo {
  /** true only once the client has agreed to the logo being shown. */
  approved: boolean;
  name: string;
  /** Path under /public, e.g. "/images/clients/acme.svg". */
  src: string;
  width: number;
  height: number;
}

/** TBC by Ayyan (fix list item 19). Never use placeholder content here. */
export const caseStudy: CaseStudy | null = null;
export const clientLogos: ClientLogo[] = [];

/** The case study if it is approved and complete; otherwise null (hidden). */
export function getApprovedCaseStudy(study: CaseStudy | null): CaseStudy | null {
  return study?.approved && study.client && study.problem && study.program && study.result ? study : null;
}

export function getApprovedLogos(logos: ClientLogo[]): ClientLogo[] {
  return logos.filter((logo) => logo.approved);
}
