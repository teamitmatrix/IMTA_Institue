import { test } from "node:test";
import assert from "node:assert/strict";
import type { CourseOffering, CourseSlug } from "@/types/content";
import { courses } from "@/data/courses";
import { courseOfferings, pricingDetails } from "@/data/enrollment";
import { getFaqs } from "@/data/faq";
import { getFlagshipFormat } from "@/data/flagship";
import { formatFees, formatSessionSchedule, formatTimeZone, summarizeOffering } from "@/lib/utils/enrollment-format";

const unscheduled: CourseOffering = {
  fees: [],
  cohort: { startDate: null, sessionDays: null, sessionTimes: null, timeZone: null, language: null },
  isScheduled: false,
};

const allUnscheduled = () =>
  Object.fromEntries(courses.map((c) => [c.slug, unscheduled])) as Record<CourseSlug, CourseOffering>;

test("shipped config has no invented fees, dates or refund terms", () => {
  for (const [slug, config] of Object.entries(courseOfferings)) {
    assert.deepEqual(Object.values(config.fees), [null, null, null], `${slug} fees`);
    assert.deepEqual(Object.values(config.cohort), [null, null, null, null, null], `${slug} cohort`);
  }
  assert.equal(pricingDetails.instalments, null);
  assert.equal(pricingDetails.refundPolicy, null);
  assert.equal(Object.keys(courseOfferings).length, courses.length);
});

test("fees format with currency codes in PKR, SAR, USD order", () => {
  assert.equal(
    formatFees([
      { currency: "PKR", amount: 25000 },
      { currency: "SAR", amount: 1200 },
      { currency: "USD", amount: 299.5 },
    ]),
    "PKR 25,000 · SAR 1,200 · USD 299.50",
  );
  assert.equal(formatFees([]), null);
});

test("time zones: PKT and AST labels, other values as entered", () => {
  assert.equal(formatTimeZone("Asia/Karachi"), "PKT");
  assert.equal(formatTimeZone("Asia/Riyadh"), "AST");
  assert.equal(formatTimeZone("PKT / AST"), "PKT / AST");
  assert.equal(
    formatSessionSchedule({ startDate: null, sessionDays: "Mon, Wed, Fri", sessionTimes: "8:00–10:00 pm", timeZone: "Asia/Karachi", language: null }),
    "Mon, Wed, Fri · 8:00–10:00 pm PKT",
  );
});

test("waitlist mode (Option B): no pricing FAQs, waitlist answer, no fee row", () => {
  const faqs = getFaqs(allUnscheduled());
  const questions = faqs.map((f) => f.question);
  assert.ok(!questions.includes("How much does it cost?"));
  assert.ok(!questions.includes("What is your refund policy?"));
  assert.match(faqs.find((f) => f.question === "What time are the sessions?")!.answer, /Join the waitlist/);

  const rows = getFlagshipFormat(unscheduled);
  assert.equal(rows.find((r) => r.label === "Next cohort")?.value, "Announced soon");
  assert.ok(!rows.some((r) => r.label === "Fee" || r.label === "Session times" || r.label === "Language"));
  assert.deepEqual(summarizeOffering(unscheduled), { fee: null, nextCohort: null });
});

test("scheduled mode (Option A): real details in FAQ, format card and card summary", () => {
  const scheduled: CourseOffering = {
    fees: [{ currency: "PKR", amount: 25000 }],
    cohort: { startDate: "2027-01-12", sessionDays: "Mon, Wed, Fri", sessionTimes: "8:00–10:00 pm", timeZone: "Asia/Karachi", language: "English" },
    isScheduled: true,
  };
  const offerings = { ...allUnscheduled(), "ai-for-professionals": scheduled };

  const faqs = getFaqs(offerings);
  assert.equal(
    faqs.find((f) => f.question === "What time are the sessions?")?.answer,
    "The next AI for Professionals cohort starts January 12, 2027. Sessions run Mon, Wed, Fri · 8:00–10:00 pm PKT. Classes are taught in English.",
  );
  assert.equal(
    faqs.find((f) => f.question === "How much does it cost?")?.answer,
    "AI for Professionals (our flagship program): PKR 25,000. Payment methods: Bank transfer, JazzCash or Easypaisa (Pakistan), Debit or credit card (international).",
  );

  const rows = Object.fromEntries(getFlagshipFormat(scheduled).map((r) => [r.label, r.value]));
  assert.equal(rows["Next cohort"], "January 12, 2027");
  assert.equal(rows["Session times"], "Mon, Wed, Fri · 8:00–10:00 pm PKT");
  assert.equal(rows["Language"], "English");
  assert.equal(rows["Fee"], "PKR 25,000");
  assert.deepEqual(summarizeOffering(scheduled), { fee: "PKR 25,000", nextCohort: "January 12, 2027" });
});
