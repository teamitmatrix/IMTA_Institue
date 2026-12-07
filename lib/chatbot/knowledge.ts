import { automationKnowledge, exploreKnowledge } from "@/lib/chatbot/explore-knowledge";
import { generalKnowledge } from "@/data/chatbot/general";
import { courses, formatCourseMeta, getCourseCardFacts, getCourseOverview, getPaidToolsNote, getRelatedCourses } from "@/data/courses";
import { finderQuestions } from "@/data/course-finder";
import { curriculum, curriculumHeading } from "@/data/curriculum";
import { cohortCta, courseOfferings, nextCohortFallback } from "@/data/enrollment";
import { courseProgram, type EnrollmentSettings } from "@/data/programs";
import { flagship, getFlagshipFormat } from "@/data/flagship";
import { legalStatus, privacyPolicy, termsOfService, type LegalDocument } from "@/data/legal";
import { applyHrefFor } from "@/data/navigation";
import { offeringPaths, skills } from "@/data/offerings";
import type { KnowledgeChunk } from "@/types/chatbot";
import type { CourseOffering, CourseSlug } from "@/types/content";
import type { Program, ProgramSlug } from "@/types/enrollment";
import { programFees } from "@/lib/enrollment/display";
import { quotePrice } from "@/lib/enrollment/pricing";
import { formatCohortDate, formatEarlyBird, formatFees, formatSessionSchedule } from "@/lib/utils/enrollment-format";

/** What can change without a deploy. Pass live values when answering. */
export interface KnowledgeFacts {
  programs: Record<ProgramSlug, Program>;
  offerings: Record<CourseSlug, CourseOffering>;
  settings: EnrollmentSettings;
  now: Date;
}

/** Short names people use for a course, besides its full name. */
const aliases: Record<CourseSlug, string[]> = {
  "ai-for-professionals": ["flagship program", "professionals course"],
  "ai-for-job-seekers": ["job seekers course", "interview prep course"],
  "ai-for-students": ["AI for Students course"],
  "ai-in-daily-life": ["daily life workshop"],
  "prompt-engineering": ["prompting course"],
  "ai-security-and-safety": ["AI security course", "AI scams course"],
  "ai-automation-and-agents": ["automation course", "AI agents course"],
  "ai-for-data-analysis": ["data analysis course", "Excel AI course"],
  "ai-for-marketing-and-content": ["marketing course", "content creation course"],
  "ai-for-business-leaders": ["leaders workshop", "executive workshop"],
};

const variants = (names: string[], patterns: string[]) => names.flatMap((name) => patterns.map((p) => p.replace("*", name)));

function courseChunks(facts: KnowledgeFacts): KnowledgeChunk[] {
  return courses.flatMap((course) => {
    const names = [course.name, ...aliases[course.slug]];
    const base = { category: "courses" as const, url: `/courses/${course.slug}`, live: false };
    const offering = facts.offerings[course.slug];
    const schedule = offering.isScheduled ? formatSessionSchedule(offering.cohort) : null;
    const fees = formatFees(offering.fees);
    const tools = getPaidToolsNote(course);
    return [
      {
        ...base, id: `course-${course.slug}`, title: `${course.name}: overview`,
        text: `${course.name} (${formatCourseMeta(course)}). ${course.description} ${getCourseOverview(course).join(" ")} Related: ${getRelatedCourses(course).map((c) => c.name).join(", ")}.`,
        questions: variants(names, ["What is *?", "Tell me about *", "* kya hai?", "* ke baare mein batayein"]),
      },
      {
        ...base, id: `course-${course.slug}-learn`, title: `${course.name}: what you learn`,
        text: `In ${course.name} you learn to: ${course.learningObjectives.join("; ")}.${course.tools.length ? ` Tools: ${course.tools.join(", ")}.` : ""}${tools ? ` ${tools}` : ""}`,
        questions: variants(names, ["What will I learn in *?", "Which tools are in *?", "* mein kya sikhaya jata hai?"]),
      },
      {
        ...base, id: `course-${course.slug}-format`, title: `${course.name}: who it is for, length and level`,
        text: `${course.name}: ${getCourseCardFacts(course).map((f) => `${f.label}: ${f.value}`).join("; ")}.${course.format.schedule ? ` ${course.format.schedule}, ${course.format.sessionLength}.` : ""} For: ${course.targetAudience.join("; ")}.`,
        questions: variants(names, ["How long is *?", "Who is * for?", "Is * for beginners?", "* kitne din ka hai?", "How many sessions in *?"]),
      },
      {
        ...base, id: `course-${course.slug}-price`, category: "pricing" as const, live: true, title: `${course.name}: price, start date and how to join`,
        text: [
          fees ? `${course.name} costs ${fees}. Pay in PKR in Pakistan, SAR in Saudi Arabia if a SAR price is shown, otherwise USD.` : `The fee for ${course.name} has not been announced yet.`,
          offering.earlyBird ? `${formatEarlyBird(offering)}.` : null,
          offering.isScheduled && offering.cohort.startDate
            ? `Next cohort starts ${formatCohortDate(offering.cohort.startDate)}. ${schedule ? `Sessions: ${schedule}.` : "Session days and times have not been announced yet."} ${cohortCta.scheduled}: ${applyHrefFor(course.slug)}`
            : `Next cohort: ${nextCohortFallback.toLowerCase()}. ${cohortCta.waitlist}: ${applyHrefFor(course.slug)}`,
        ].filter(Boolean).join(" "),
        questions: variants(names, ["How much is *?", "When does * start?", "How do I join *?", "* ki fees kitni hai?", "* kab shuru hoga?"]),
      },
    ];
  });
}

function catalogChunks(): KnowledgeChunk[] {
  const list = (filter: (c: (typeof courses)[number]) => boolean) => courses.filter(filter).map((c) => `${c.name} (${formatCourseMeta(c)})`).join("; ");
  const chunk = (id: string, title: string, text: string, questions: string[], url = "/courses"): KnowledgeChunk => ({ id, category: "courses", title, url, text, questions, live: false });
  return [
    chunk("catalog-all", "All courses", `10 courses for individuals: ${list(() => true)}. Plus the AI & Tech Foundations for Students program, which has no catalog page and is applied for at /apply?program=students.`,
      ["What courses do you offer?", "List all courses", "Show me your courses", "Kaun kaun se courses hain?", "Courses ki list dein", "How many courses are there?", "آپ کے کون سے کورسز ہیں؟"]),
    chunk("catalog-beginner", "Courses for beginners", `Good first courses: ${list((c) => ["Beginner", "All levels", "Beginner to intermediate"].includes(c.format.level ?? "") || Boolean(c.format.experience))}.`,
      ["Which course is for beginners?", "I'm new to AI, where do I start?", "Beginner ke liye kaun sa course hai?", "Mujhe AI bilkul nahi aata", "Where should I start?"]),
    chunk("catalog-workshops", "Workshops and short courses", `Workshops: ${list((c) => /workshop/.test(c.format.duration))}. Two-week courses: ${list((c) => c.format.duration === "2 weeks")}.`,
      ["Do you have workshops?", "Which is the shortest course?", "Weekend course hai?", "1 day course", "Chota course kaun sa hai?"]),
    chunk("catalog-advanced", "Intermediate and advanced courses", `${list((c) => c.format.level === "Intermediate")} is the Intermediate course. New to AI? Start with Prompt Engineering or AI in Daily Life.`,
      ["Do you have advanced courses?", "Which course is for people who already use AI?", "Advance course hai?", "I already know ChatGPT"]),
    chunk("catalog-skills", "Skills you can learn", skills.map((s) => `${s.title}: ${s.description}`).join(". "),
      ["What skills will I learn?", "Can I learn to build AI agents?", "Kya AI agents banana sikhate hain?", "Do you teach automation?"], "/"),
    chunk("catalog-not-offered", "Topics that are not in the catalog", "The catalog teaches practical, no-code AI use. It does not list courses in Python, machine learning or deep learning engineering, data science with code, web development, graphic design or cybersecurity certification. AI Security & Safety covers scams, data protection and company AI risks. For anything else, see /courses.",
      ["Do you teach Python?", "Do you have a machine learning course?", "Web development course hai?", "Do you teach data science?", "Graphic design sikhate hain?", "Do you teach ethical hacking?"]),
    chunk("compare-students", "AI for Students vs AI & Tech Foundations for Students", "They are different. AI for Students is a catalog course: 3 weeks, 6 live sessions, Beginner, about studying with AI. AI & Tech Foundations for Students is a separate enrolment program with its own price and start date; it needs proof that you are a student. Its detailed syllabus is not published yet.",
      ["What is the difference between AI for Students and AI & Tech Foundations for Students?", "Students ke liye kaun sa course behtar hai?", "Which student course should I choose?", "What is the syllabus of AI & Tech Foundations?"]),
    ...[...new Set(courses.flatMap((c) => c.tools))].map((tool) =>
      chunk(`tool-${tool.toLowerCase().replace(/\s+/g, "-")}`, `Courses that use ${tool}`, `${tool} is used in: ${list((c) => c.tools.includes(tool))}.`,
        [`Which course teaches ${tool}?`, `Do you teach ${tool}?`, `I want to learn ${tool}`, `${tool} kis course mein hai?`, `${tool} sikhate hain?`])),
    ...offeringPaths.map((p) => chunk(`path-${p.key}`, `For ${p.audience.toLowerCase()}`, `${p.title}. ${p.description} Options: ${p.links.map((l) => `${l.label} (${l.href})`).join("; ")}. ${p.cta.label}: ${p.cta.href}`,
      p.key === "students" ? ["What do you have for students?", "I am a university student", "Student ke liye kya hai?", "Main student hun"]
        : p.key === "professionals" ? ["What do you have for working professionals?", "I have a full-time job", "Job karne walon ke liye kya hai?", "Main job karta hun"]
          : ["What do you have for businesses?", "I own a business", "Business ke liye kya hai?", "Mera business hai"], p.cta.href)),
    ...finderQuestions.filter((q) => q.id === "goals").flatMap((q) => q.options.map((o) => {
      const ranked = Object.entries(o.weights).sort((a, b) => b[1] - a[1]).map(([slug]) => courses.find((c) => c.slug === slug)!);
      return chunk(`goal-${o.value}`, `Goal: ${o.label}`, `To ${o.label.charAt(0).toLowerCase()}${o.label.slice(1)}, look at ${ranked.map((c) => `${c.name} (${formatCourseMeta(c)}): ${c.description}`).join(" Also: ")}`,
        [`Which course helps me ${o.label.toLowerCase()}?`, `I want to ${o.label.toLowerCase()}`, `Course to ${o.label.toLowerCase()}`], `/courses/${ranked[0].slug}`);
    })),
  ];
}

function flagshipChunks(facts: KnowledgeFacts): KnowledgeChunk[] {
  const chunk = (id: string, title: string, url: string, text: string, questions: string[], live = false): KnowledgeChunk => ({ id, category: "curriculum", title, url, text, questions, live });
  return [
    chunk("flagship-audience", "AI for Professionals: who it is for and what you get", "/flagship", `${flagship.whoItsFor.title}: ${flagship.whoItsFor.items.join("; ")}. ${flagship.whatYouGet.title}: ${flagship.whatYouGet.items.join("; ")}.`,
      ["Who is the flagship program for?", "What do I get in AI for Professionals?", "I work in HR, is it useful?", "I work in finance or accounts", "Is it good for managers?", "HR walon ke liye hai?"]),
    chunk("flagship-format", "AI for Professionals: format", "/flagship", getFlagshipFormat(facts.offerings[flagship.slug]).map((r) => `${r.label}: ${r.value}`).join(". "),
      ["What is the format of the flagship program?", "How many hours is AI for Professionals?", "How many classes per week?", "Hafte mein kitni classes hain?", "Class kitne ghante ki hai?"], true),
    chunk("curriculum-overview", "AI for Professionals: curriculum overview", "/flagship#curriculum", `${curriculumHeading} ${curriculum.map((w) => `Week ${w.week}: ${w.theme} (${w.sessions.map((s) => s.title).join(", ")})`).join(". ")}.`,
      ["What is the curriculum?", "Show me the syllabus", "What topics are covered?", "Syllabus kya hai?", "Course outline", "Curriculum dikhayein", "نصاب کیا ہے؟"]),
    ...curriculum.map((w) => chunk(`curriculum-week-${w.week}`, `AI for Professionals, week ${w.week}: ${w.theme}`, "/flagship#curriculum",
      `Week ${w.week}, ${w.theme}. ${w.sessions.map((s) => `Session ${s.number}, ${s.title}: ${s.description}.`).join(" ")}`,
      [`What happens in week ${w.week}?`, `Week ${w.week} mein kya hoga?`, ...w.sessions.flatMap((s) => [`What is session ${s.number}?`, `Do you teach ${s.title.toLowerCase()}?`])])),
  ];
}

function priceChunks({ programs, offerings, now }: KnowledgeFacts): KnowledgeChunk[] {
  const describe = (p: Program) => ({ early: formatEarlyBird({ earlyBird: programFees(p, now).earlyBird } as CourseOffering) });
  // Spelled out per country: a bare "PKR 2,499 · USD 39" was once read as riyals for Saudi Arabia.
  const line = (p: Program) => {
    const until = programFees(p, now).earlyBird?.until;
    const byCountry = [["Pakistan", "PK"], ["Saudi Arabia", "SA"], ["every other country", "US"]].map(([place, code]) => {
      const q = quotePrice(p, code, now);
      const money = (amount: number) => formatFees([{ currency: q.currency, amount }]);
      return `in ${place} ${q.earlyBirdApplied ? `${money(q.amount)} (early bird), regular ${money(q.regular)}` : `${money(q.regular)}${until ? " (no early-bird price here)" : ""}`}`;
    });
    return `${p.name} costs: ${byCountry.join("; ")}.${until ? ` Early bird is until ${formatCohortDate(until)}.` : ""}${p.isOpen ? "" : " Applications are closed right now."}`;
  };
  const started = (p: Program) => p.startDate < now.toISOString().slice(0, 10);
  const starts = (p: Program) => `${p.name} ${started(p) ? "started" : "starts"} ${formatCohortDate(p.startDate)}. ${p.scheduleText ? `Schedule: ${p.scheduleText}.` : "Session days and times have not been announced yet."}`;
  const all = Object.values(programs);
  const others = courses.filter((c) => !courseProgram[c.slug]);
  const priced = others.filter((c) => offerings[c.slug].fees.length > 0);
  const otherFees = [
    ...priced.map((c) => `${c.name}: ${formatFees(offerings[c.slug].fees)}.`),
    priced.length === others.length ? "" : `Fees for ${priced.length ? "the remaining" : "the other"} catalog courses have not been announced.`,
  ].join(" ");
  const dated = others.filter((c) => offerings[c.slug].isScheduled).map((c) => `${c.name} starts ${formatCohortDate(offerings[c.slug].cohort.startDate!)}.`).join(" ");
  const s = programs.students;
  const chunk = (id: string, category: KnowledgeChunk["category"], title: string, text: string, questions: string[], url = "/apply"): KnowledgeChunk => ({ id, category, title, url, text, questions, live: true });
  return [
    chunk("pricing-all", "pricing", "Prices", `${all.map(line).join(" ")} ${otherFees} The price shown in the form when you apply is the one that counts.`,
      ["How much does it cost?", "What are your fees?", "Price list", "Fees kitni hai?", "Course ki qeemat kya hai?", "Kitne paise lagenge?", "What is the price in dollars?", "Saudi riyal mein fees?", "فیس کتنی ہے؟"]),
    chunk("pricing-early-bird", "pricing", "Early bird",
      all.map(describe).some((d) => d.early) ? all.map(line).join(" ") + " After that the regular price applies." : "There is no early-bird price right now; the regular prices apply.",
      ["Is there an early bird discount?", "When does the early bird end?", "Early bird kab tak hai?", "Is there any offer right now?", "Koi offer chal rahi hai?"]),
    chunk("pricing-price-lock", "pricing", "Which price applies to me", "Your price is fixed when you submit the application. Applying before the early-bird deadline keeps the early-bird price on that application; a new application gets the price of that day.",
      ["Will my price change after I apply?", "If I apply early and pay later, which price?", "Baad mein pay karun to kya price hogi?"]),
    chunk("dates-start", "dates", "Start dates", `${all.map(starts).join(" ")} ${dated} Other courses: dates are announced to the waitlist.`,
      ["When do classes start?", "When is the next batch?", "Next cohort date", "Classes kab shuru hongi?", "Agla batch kab hai?", "Start date kya hai?", "کلاسیں کب شروع ہوں گی؟"]),
    chunk("dates-times", "dates", "Class days and times", `${all.map(starts).join(" ")} Session times are scheduled for each cohort's time zone.`,
      ["What time are the classes?", "Which days are the sessions?", "Are classes in the evening?", "Weekend classes?", "Class ka time kya hai?", "Kis din class hoti hai?", "Raat ko class hai?", "I work 9 to 5, can I attend?"]),
    chunk("program-students", "courses", s.name, `${s.name} is a live enrolment program for students. ${line(s)} ${starts(s)} Apply: /apply?program=students . A university email or a student ID is needed. Its detailed syllabus is not published on the website yet.`,
      variants([s.name, "AI and Tech Foundations", "the students program"], ["What is *?", "How much is *?", "When does * start?", "* ki fees?", "Student fees kitni hai for *?"]), "/apply?program=students"),
    chunk("apply-open", "apply", "Are applications open", all.map((p) => `${p.name}: applications are ${p.isOpen ? "open" : "closed right now"}.`).join(" "),
      ["Are admissions open?", "Is registration open?", "Can I still apply?", "Admissions khule hain?", "Last date to apply?", "Apply karne ki aakhri tareekh?"]),
  ];
}

/** The legal pages go in only after IMTA approves them; until then only plain facts (data/chatbot/general.ts). */
function legalChunks(): KnowledgeChunk[] {
  if (!legalStatus.approved) return [];
  const chunks = (doc: LegalDocument, url: string) => doc.sections.map((s, i): KnowledgeChunk => ({
    id: `legal${url.replace("/", "-")}-${i}`, category: "privacy", title: `${doc.title}: ${s.heading}`, url,
    text: [...(s.paragraphs ?? []), ...(s.items ?? [])].join(" "), questions: [`${s.heading} in the ${doc.title}`], live: false,
  }));
  return [...chunks(privacyPolicy, "/privacy"), ...chunks(termsOfService, "/terms")];
}

export function buildKnowledge(facts: KnowledgeFacts): KnowledgeChunk[] {
  return [
    ...generalKnowledge(facts.settings),
    ...catalogChunks(),
    ...courseChunks(facts),
    ...flagshipChunks(facts),
    ...priceChunks(facts),
    ...exploreKnowledge(),
    ...automationKnowledge(),
    ...legalChunks(),
  ].map((c) => ({ ...c, text: c.text.replace(/\s+/g, " ").trim() }));
}

/** Offerings from the config files alone, for building the knowledge without a database. */
export function configOfferings(programs: Record<ProgramSlug, Program>, now: Date): Record<CourseSlug, CourseOffering> {
  const today = now.toISOString().slice(0, 10);
  return Object.fromEntries(courses.map(({ slug }) => {
    const config = courseOfferings[slug];
    const key = courseProgram[slug];
    const program = key ? programs[key] : null;
    const start = program?.startDate ?? config.cohort.startDate;
    const upcoming = start && start >= today && program?.isOpen !== false ? start : null;
    const fees = program ? programFees(program, now) : { fees: Object.entries(config.fees).flatMap(([currency, amount]) => (amount === null ? [] : [{ currency, amount }])) };
    return [slug, { ...fees, cohort: { ...config.cohort, startDate: upcoming, sessionDays: program?.scheduleText ?? config.cohort.sessionDays }, isScheduled: upcoming !== null }];
  })) as Record<CourseSlug, CourseOffering>;
}
