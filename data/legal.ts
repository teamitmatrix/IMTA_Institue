import { site } from "@/data/site";

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * Final: approved for publishing on 26 Nov 2026.
 *
 * Privacy Policy and Terms of Service drafted from what the code actually
 * does (forms, Supabase storage, rate limiting). They are NOT legal advice and
 * must be approved by IMTA before `approved` is set to true.
 *
 * While `approved` is false:
 * - /privacy and /terms are `noindex` and left out of the sitemap;
 * - a "Draft" note shows (reviewer wording in development, a short notice for visitors in production).
 *
 * Values left null below need a decision from IMTA; their sections or
 * sentences stay hidden until filled.
 * ─────────────────────────────────────────────────────────────────────────────
 */
export const legalStatus = {
  approved: true,
  /** ISO date shown as "Last updated", e.g. "2026-12-01". null = hidden. */
  lastUpdated: "2026-11-26" as string | null,
};

export const legalConfig = {
  /** Registered legal entity name, e.g. "IMTA (Private) Limited". null = brand name only. */
  legalEntity: "IMTA Solutions" as string | null,
  /** Registered address. null = hidden. */
  address: "6th Road Center, 4th Floor, Office 407, 6th Road, Rawalpindi, Pakistan" as string | null,
  /** Phone for privacy questions. null = hidden. */
  phone: "+92 311 6886608" as string | null,
  /** Contact for privacy requests. */
  privacyEmail: site.contactEmail,
  /** e.g. "We keep application and inquiry records for up to 24 months after our last contact with you." null = generic wording. */
  retention:
    "We keep your information only as long as we need it to run our courses, meet legal obligations or resolve disputes, and then delete or anonymize it securely. Payment screenshots and student ID images are deleted 6 months after your cohort ends. A student ID uploaded for an application that was never submitted is deleted after about a day. An application that is never paid expires when its seat hold ends and is deleted about a week later." as
      | string
      | null,
  /** e.g. "the laws of Pakistan, and the courts of Karachi". null = section hidden. */
  governingLaw: null as string | null,
  /** e.g. 16. null = generic "age of majority" wording. */
  minimumAge: 13 as number | null,
};

export type LegalSection = { heading: string; paragraphs?: string[]; items?: string[] };
export type LegalDocument = { title: string; description: string; intro: string; sections: LegalSection[] };

const operator = legalConfig.legalEntity
  ? `${site.name}, operated by ${legalConfig.legalEntity}`
  : `${site.name}, a part of ${site.parent.name}`;

const ageSentence = legalConfig.minimumAge
  ? `Our website and courses are not intended for anyone under ${legalConfig.minimumAge}, and we do not knowingly collect their information. If we learn that we have, we will delete it.`
  : "If you are under the age of majority where you live, please ask a parent or guardian to review this policy and contact us with you.";

const contactLine = [
  `Email ${legalConfig.privacyEmail}.`,
  legalConfig.phone ? `Phone ${legalConfig.phone}.` : null,
  legalConfig.address ? `Address: ${legalConfig.address}.` : null,
]
  .filter(Boolean)
  .join(" ");

export const privacyPolicy: LegalDocument = {
  title: "Privacy Policy",
  description: `How ${site.name} collects, uses and protects the information you share through our website.`,
  intro: `This policy explains what information ${operator} ("we", "us") collects through this website, why we collect it and the choices you have.`,
  sections: [
    {
      heading: "Information you give us",
      paragraphs: ["When you apply for a program or join a waitlist, we collect:"],
      items: [
        "Your full name (printed on your certificate), email address, WhatsApp number and country",
        "The program or course, your role or which option best describes you, and any message you add",
        "For students: your university, and an image of your student ID if you do not use a university email",
        "If you ask for a scholarship: your reference and any note. Only our admissions staff see these",
        "Your payment method, the price shown to you, any group or referral code, and how you heard about us",
        "If you pay by bank, JazzCash or Easypaisa: your payment screenshot and the details read from it (amount, transaction ID, date, names and the last digits of the receiving account)",
        "Campaign tags (UTM parameters) in the link that brought you here, kept in your browser until you close the tab",
      ],
    },
    {
      heading: "Team training requests",
      paragraphs: ["When you ask about training for your company, we collect:"],
      items: [
        "Company name, work email, team size and country",
        "Your preferred format (online or on-site) and timeline",
        "Any notes you add, and campaign tags (UTM parameters) in the link that brought you here",
      ],
    },
    {
      heading: "Information collected automatically",
      paragraphs: [
        "When you submit a form, we also record the page you submitted it from, your browser's user-agent string, the time of submission and a one-way hashed (salted) version of your IP address. We do not store your raw IP address.",
        "To stop spam and abuse, we keep short-lived rate-limit records that contain only hashed values of your IP address and email address. These are usually deleted within about a day.",
        "We use only the cookies this website needs to work, such as staff sign-in. We do not use analytics, advertising or tracking cookies. You can block cookies in your browser.",
      ],
    },
    {
      heading: "How we use your information",
      items: [
        "To review your application or request and contact you about it",
        "To tell you about cohort dates if you join a waitlist",
        "To arrange training for your company if you send a team request",
        "To process payments and send you messages about your application, payment and classes",
        "To protect the website and our forms from spam, fraud and abuse",
        "To meet legal obligations and enforce our terms",
      ],
      paragraphs: ["We do not sell, trade or rent your personal information, and we do not use it for advertising."],
    },
    {
      heading: "Where your information is stored",
      paragraphs: [
        "Form submissions and uploaded files are stored with Supabase, our database and file storage provider. Uploaded files are private. Access is restricted to our server and to authorized IMTA staff.",
        "Our website hosting provider may keep standard server logs, such as IP addresses and request times, for security and reliability.",
        "Our team works in Pakistan, Saudi Arabia and the United States, so your information may be accessed from those countries.",
      ],
    },
    {
      heading: "Sharing",
      paragraphs: [
        "To check a payment screenshot, we send only that image to an AI provider (OpenAI), without your application details. A person makes the decision. Card payments are processed by Stripe; we do not see or store your card number.",
        "If you use the chat on this website, your messages are sent to an AI provider (OpenAI) to write the replies. We do not keep the conversation. Please do not enter personal or payment details.",
        "We share your information only with service providers that help us run the website (such as our database, hosting, email, WhatsApp and payment providers), within IMTA to respond to you, when the law, a court or a government authority requires it, in a merger or acquisition of our business, or when you ask us to.",
        "Links to Facebook, Instagram and other sites take you to services with their own privacy policies.",
      ],
    },
    {
      heading: "How we protect it",
      paragraphs: [
        "We use technical and organizational measures to protect your information, including encrypted connections (HTTPS), private file storage and access limited to authorized staff. No method of sending or storing data over the internet is completely secure, so we cannot guarantee absolute security.",
      ],
    },
    {
      heading: "How long we keep it",
      paragraphs: [
        legalConfig.retention ??
          "We keep application and inquiry records only as long as we need them to respond to you, run our courses and meet legal obligations. If you submit a form again, we update your existing record instead of creating a new one.",
      ],
    },
    {
      heading: "Your choices and rights",
      paragraphs: [
        "Depending on where you live, you may have the right to:",
      ],
      items: [
        "See the personal information we hold about you",
        "Correct information that is wrong",
        "Ask us to delete your information",
        "Stop receiving marketing messages from us",
        "Receive a copy of your information in a portable format",
      ],
    },
    {
      heading: "How to use your rights",
      paragraphs: [
        `Email ${legalConfig.privacyEmail} from the address you used and we will respond as soon as we can.`,
      ],
    },
    { heading: "Children", paragraphs: [ageSentence] },
    {
      heading: "Changes to this policy",
      paragraphs: [
        "If we change this policy, we will update this page and the \"Last updated\" date at the top. For significant changes we will ask for your consent where the law requires it.",
      ],
    },
    { heading: "Contact us", paragraphs: [contactLine] },
  ],
};

export const termsOfService: LegalDocument = {
  title: "Terms of Service",
  description: `The terms that apply when you use the ${site.name} website and apply for our courses.`,
  intro: `These terms apply to your use of this website and to applications for courses run by ${operator} ("we", "us"). By using the website or submitting a form, you agree to them.`,
  sections: [
    {
      heading: "Applications and waitlists",
      paragraphs: [
        "Submitting an application or joining a waitlist does not guarantee a place in a course. Your place is confirmed only when our team confirms it with you in writing and any fee due has been paid.",
        "Please give accurate information in our forms. We may decline an application at our discretion.",
      ],
    },
    {
      heading: "Fees and refunds",
      paragraphs: [
        "Fees are as shown on this website or as confirmed to you by our team before you pay. Refunds follow the refund policy published on this website at the time you enroll.",
      ],
    },
    {
      heading: "Live sessions and recordings",
      paragraphs: [
        "Sessions are recorded so enrolled participants can catch up. Recordings are for your own learning only. Please do not share, publish or redistribute them.",
      ],
    },
    {
      heading: "Course materials",
      paragraphs: [
        "Course materials, including slides, templates and prompt libraries, belong to IMTA or its licensors. You may use them for your own learning and in your own work. You may not resell them or publish them as your own course or product.",
      ],
    },
    {
      heading: "Certificates",
      paragraphs: [
        "Certificates of completion are issued to participants who meet the completion requirements of their course, as explained during the course.",
      ],
    },
    {
      heading: "Third-party AI tools",
      paragraphs: [
        "Our courses use third-party tools such as ChatGPT, Claude, Gemini, Copilot, Zapier, Make and n8n. Your use of these tools is governed by their own terms, and you are responsible for your own accounts and any plan costs. Do not enter confidential information into these tools unless you are allowed to share it.",
      ],
    },
    {
      heading: "Acceptable use",
      paragraphs: [
        "Do not misuse this website or its forms, including sending spam, submitting false information, attempting to break our security or collecting data from the site by automated means.",
      ],
    },
    {
      heading: "No guaranteed outcomes",
      paragraphs: [
        "We work to make our courses practical and useful, but we cannot guarantee any particular result, such as a job offer, interview outcome, promotion or business result.",
      ],
    },
    {
      heading: "Limitation of liability",
      paragraphs: [
        "To the extent permitted by law, this website and its content are provided as is, and we are not liable for indirect or consequential losses arising from your use of the website or our courses.",
      ],
    },
    {
      heading: "Changes to these terms",
      paragraphs: ["We may update these terms. The version on this page at the time you use the website applies."],
    },
    ...(legalConfig.governingLaw
      ? [{ heading: "Governing law", paragraphs: [`These terms are governed by ${legalConfig.governingLaw}.`] }]
      : []),
    { heading: "Contact us", paragraphs: [contactLine] },
  ],
};
