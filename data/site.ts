/**
 * Brand, contact and company facts from the BRD.
 * Items marked TBC still need confirmation from IMTA (BRD §L).
 */
export const site = {
  name: "IMTA AI Institute",
  tagline: "Practical AI skills for your career, your studies and your daily life.",
  description:
    "Hands-on AI courses taught live by people who build AI for real clients. Learn to use AI at work, ace AI-era job interviews, study smarter and stay safe from AI scams.",
  contactEmail: "institute@imta.io",
  parent: {
    name: "IMTA",
    // TBC: parent company URL is not in the PDF (BRD §L item 8).
    url: "https://imta.io",
  },
  locations: ["Pakistan", "Saudi Arabia", "USA"],
  /** Official social profiles — footer buttons and Organization `sameAs`. */
  social: [
    { network: "facebook", label: "Facebook", url: "https://www.facebook.com/profile.php?id=61596705149869" },
    { network: "instagram", label: "Instagram", url: "https://www.instagram.com/imtaaiinstitute/" },
  ],
  copyright: "© 2026 IMTA. All rights reserved.",
} as const;
