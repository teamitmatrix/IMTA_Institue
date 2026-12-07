import { test } from "node:test";
import assert from "node:assert/strict";
import { applicationSchema } from "@/lib/validations/application";
import { teamInquirySchema } from "@/lib/validations/team-inquiry";
import { checkSpamTraps } from "@/lib/security/spam";
import { countries } from "@/data/countries";

const validApplication = {
  fullName: "Jordan Lee",
  email: "  Jordan.Lee@Example.COM ",
  currentRole: "Analyst",
  course: "prompt-engineering",
  country: "US",
  learnerStatus: "professional",
  message: "",
  website: "",
  startedAt: 1_700_000_000_000,
};

test("valid application parses and normalizes email + empty message", () => {
  const result = applicationSchema.safeParse(validApplication);
  assert.equal(result.success, true);
  assert.equal(result.data?.email, "jordan.lee@example.com");
  assert.equal(result.data?.message, undefined);
});

test("application rejects bad email formats", () => {
  for (const email of ["", "not-an-email", "a@b", "a b@c.com", "@example.com"]) {
    const result = applicationSchema.safeParse({ ...validApplication, email });
    assert.equal(result.success, false, `expected "${email}" to be rejected`);
  }
});

test("application requires every required field", () => {
  for (const field of ["fullName", "email", "currentRole", "course", "country", "learnerStatus", "startedAt"]) {
    const input: Record<string, unknown> = { ...validApplication };
    delete input[field];
    assert.equal(applicationSchema.safeParse(input).success, false, `missing ${field} should fail`);
  }
});

test("application rejects unknown course, country and status values", () => {
  assert.equal(applicationSchema.safeParse({ ...validApplication, course: "free-money" }).success, false);
  assert.equal(applicationSchema.safeParse({ ...validApplication, country: "XX" }).success, false);
  assert.equal(applicationSchema.safeParse({ ...validApplication, learnerStatus: "admin" }).success, false);
});

test("application enforces length limits and link-stuffing", () => {
  assert.equal(applicationSchema.safeParse({ ...validApplication, fullName: "A" }).success, false);
  assert.equal(applicationSchema.safeParse({ ...validApplication, message: "x".repeat(1001) }).success, false);
  const spammy = "see https://a.com https://b.com https://c.com";
  assert.equal(applicationSchema.safeParse({ ...validApplication, message: spammy }).success, false);
  assert.equal(applicationSchema.safeParse({ ...validApplication, message: "my portfolio: https://me.dev" }).success, true);
});

test("a filled honeypot passes the schema so the server can drop it silently", () => {
  const parsed = applicationSchema.safeParse({ ...validApplication, website: "http://spam" });
  assert.equal(parsed.success, true);
  assert.deepEqual(checkSpamTraps(parsed.data!), { spam: true, reason: "honeypot" });
  assert.equal(applicationSchema.safeParse({ ...validApplication, website: "x".repeat(501) }).success, false);
});

const validInquiry = {
  companyName: "Acme Corp",
  workEmail: "SAM@acme.com",
  teamSize: "51-200",
  format: "online",
  country: "US",
  timeline: "Within 1 month",
  message: "",
  website: "",
  startedAt: 1_700_000_000_000,
};

test("valid team inquiry parses", () => {
  const result = teamInquirySchema.safeParse(validInquiry);
  assert.equal(result.success, true);
  assert.equal(result.data?.workEmail, "sam@acme.com");
  assert.equal(result.data?.message, undefined);
});

test("team inquiry accepts only the listed sizes, formats and timelines", () => {
  for (const bad of [{ teamSize: "1000+" }, { teamSize: "" }, { format: "either" }, { timeline: "someday" }, { companyName: "A" }]) {
    assert.equal(teamInquirySchema.safeParse({ ...validInquiry, ...bad }).success, false, JSON.stringify(bad));
  }
  assert.equal(teamInquirySchema.safeParse({ ...validInquiry, teamSize: "200+", format: "on_site" }).success, true);
});

test("both forms reject the blank 'Select country' default", () => {
  const blank = applicationSchema.safeParse({ ...validApplication, country: "" });
  assert.equal(blank.success, false);
  assert.equal(blank.error?.issues[0]?.message, "Please choose your country.");
  assert.equal(teamInquirySchema.safeParse({ ...validInquiry, country: "" }).success, false);
});

test("country list pins PK, SA, AE, US first and lists each code once", () => {
  assert.deepEqual(countries.slice(0, 4).map((c) => c.code), ["PK", "SA", "AE", "US"]);
  assert.equal(new Set(countries.map((c) => c.code)).size, countries.length);
});
