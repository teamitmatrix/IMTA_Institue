import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { courses, getCourseCardFacts, getCourseBySlug, getPaidToolsNote, paidToolsNote } from "@/data/courses";
import { getFaqs } from "@/data/faq";
import { whyNow } from "@/data/home";
import { footerNav, mainNav } from "@/data/navigation";
import { offeringPaths } from "@/data/offerings";
import { caseStudy, clientLogos, getApprovedCaseStudy, getApprovedLogos } from "@/data/teams";
import type { CourseOffering, CourseSlug } from "@/types/content";

const pages = new Set(["/flagship", "/for-teams", "/courses", "/faq", "/apply", "/explore", "/about", "/privacy", "/terms"]);
const isRealPage = (href: string) => {
  const path = href.split(/[#?]/)[0];
  const course = path.match(/^\/courses\/(.+)$/);
  return course ? Boolean(getCourseBySlug(course[1])) : pages.has(path);
};

test("there is one entry path each for students, professionals and businesses, and links resolve", () => {
  assert.deepEqual(offeringPaths.map((p) => p.key), ["students", "professionals", "business"]);
  for (const path of offeringPaths) {
    for (const { href } of [...path.links, path.cta]) assert.ok(isRealPage(href), href);
  }
});

test("header and footer link to pages, not homepage anchors", () => {
  for (const { href } of [...mainNav, ...footerNav.flatMap((g) => g.items)]) assert.ok(isRealPage(href), href);
});

test("every course shows Level, Duration, Live sessions, Format in that order", () => {
  for (const course of courses) {
    const facts = getCourseCardFacts(course);
    assert.deepEqual(facts.map((f) => f.label), ["Level", "Duration", "Live sessions", "Format"], course.slug);
    for (const fact of facts) assert.ok(fact.value, `${course.slug} ${fact.label}`);
  }
  const value = (slug: string, key: string) => getCourseCardFacts(getCourseBySlug(slug)!).find((f) => f.key === key)?.value;
  assert.equal(value("ai-for-business-leaders", "level"), "For managers and executives");
  assert.equal(value("ai-in-daily-life", "level"), "No experience needed");
  assert.equal(value("ai-in-daily-life", "sessions"), "Live workshop"); // no invented count
  assert.equal(value("ai-for-professionals", "sessions"), "12 live sessions");
});

test("paid-tools note is on Zapier/Make courses and in the FAQ", () => {
  assert.equal(
    paidToolsNote,
    "Some automation exercises may need a paid or trial plan of Zapier or Make; n8n can be self-hosted for free.",
  );
  assert.deepEqual(
    courses.filter((c) => getPaidToolsNote(c)).map((c) => c.slug),
    ["ai-for-professionals", "ai-automation-and-agents"],
  );
  const none: CourseOffering = {
    fees: [],
    cohort: { startDate: null, sessionDays: null, sessionTimes: null, timeZone: null, language: null },
    isScheduled: false,
  };
  const offerings = Object.fromEntries(courses.map((c) => [c.slug, none])) as Record<CourseSlug, CourseOffering>;
  assert.ok(getFaqs(offerings).some((f) => f.answer.includes(paidToolsNote)));
});

test("unsourced claims are gone", () => {
  const copy = JSON.stringify([whyNow, courses]) + readFileSync("data/seo.ts", "utf8");
  for (const claim of [/employers expect/i, /interviewers now ask/i, /employers now ask/i, /took hours now take/i, /get (you|them) hired/i]) {
    assert.doesNotMatch(copy, claim);
  }
});

test("case study and logos stay hidden until approved", () => {
  assert.equal(getApprovedCaseStudy(caseStudy), null);
  assert.deepEqual(getApprovedLogos(clientLogos), []);
  const study = { approved: true, client: "Client", problem: "p", program: "d", result: "r" };
  assert.equal(getApprovedCaseStudy(study), study);
  assert.equal(getApprovedCaseStudy({ ...study, approved: false }), null);
  assert.equal(getApprovedCaseStudy({ ...study, result: "" }), null);
});

test("softened-copy migration matches the catalog", () => {
  const sql = readFileSync("supabase/migrations/20261124000100_soften_course_copy.sql", "utf8");
  for (const slug of ["ai-for-job-seekers", "ai-for-students"]) {
    assert.ok(sql.includes(getCourseBySlug(slug)!.description.replaceAll("'", "''")), slug);
  }
});
