import { test } from "node:test";
import assert from "node:assert/strict";
import { countryCodes } from "@/data/countries";
import { dialCodes, toE164 } from "@/data/dial-codes";
import { applyHrefFor } from "@/data/navigation";
import { isUniversityEmail, sniffFileType, STUDENT_ID_PATH } from "@/lib/enrollment/eligibility";
import { formatMoney } from "@/lib/enrollment/money";
import { enrollmentSchema, isScholarshipRequest, needsPaymentMethod, quoteSchema, studentIdUploadSchema } from "@/lib/validations/enrollment";

const professional = {
  program: "professionals",
  fullName: "Ali Khan",
  email: " ALI@Example.com ",
  whatsappCountry: "PK",
  whatsappNumber: "0300 1234567",
  country: "PK",
  profileType: "job_seeker",
  roleCompany: "",
  university: "",
  isScholarship: false,
  scholarshipReference: "",
  scholarshipNote: "",
  discountCode: "",
  paymentMethod: "jazzcash",
  source: "",
  consentTerms: true,
  consentWhatsapp: false,
  expectedAmount: 14999,
  expectedCurrency: "PKR",
  website: "",
  startedAt: 1_700_000_000_000,
};
const student = { ...professional, program: "students", profileType: null, university: "NED" };

/** Field names with errors. */
const bad = (input: unknown) =>
  [...new Set(enrollmentSchema.safeParse(input).error?.issues.map((i) => String(i.path[0])) ?? [])].sort().join();

test("valid professional and student applications parse", () => {
  const result = enrollmentSchema.safeParse(professional);
  assert.equal(result.success, true);
  assert.equal(result.data?.email, "ali@example.com");
  assert.equal(result.data?.source, undefined);
  assert.equal(bad(student), "");
});

test("every problem is reported at once, including conditional fields", () => {
  assert.equal(
    bad({ ...professional, fullName: "A", email: "x", whatsappNumber: "12", country: "", profileType: "", consentTerms: false }),
    "consentTerms,country,email,fullName,profileType,whatsappNumber",
  );
});

test("fields depend on program and country", () => {
  assert.equal(bad({ ...professional, profileType: "" }), "profileType");
  assert.equal(bad({ ...student, university: " " }), "university");
  assert.equal(bad({ ...professional, paymentMethod: null }), "paymentMethod");
  assert.equal(bad({ ...professional, country: "SA", paymentMethod: "" }), ""); // card: no method to choose
  assert.equal(bad({ ...professional, fullName: "x".repeat(81) }), "fullName");
  assert.equal(bad({ ...student, isScholarship: true, scholarshipReference: "NED office", scholarshipNote: "x".repeat(501) }), "scholarshipNote");
});

test("scholarship: students in Pakistan only; needs a reference, not a payment method", () => {
  const request = { ...student, isScholarship: true, paymentMethod: "" };
  assert.equal(bad(request), "scholarshipReference");
  assert.equal(bad({ ...request, scholarshipReference: "NED student office, 021 1234567" }), "");
  assert.equal(isScholarshipRequest({ ...request, country: "SA" }), false);
  assert.equal(isScholarshipRequest({ ...professional, isScholarship: true }), false);
  assert.equal(bad({ ...professional, isScholarship: true, paymentMethod: "" }), "paymentMethod"); // can't skip payment
  assert.equal(needsPaymentMethod({ program: "students", country: "" }), false);
});

test("a filled honeypot parses, so the server can reject it without naming the trap", () => {
  assert.equal(bad({ ...professional, website: "http://spam" }), "");
});

test("WhatsApp numbers become E.164", () => {
  for (const input of ["0300 1234567", "3001234567", "+92 300 1234567", "0092-300-1234567"]) {
    assert.equal(toE164("PK", input), "+923001234567", input);
  }
  assert.equal(toE164("SA", "050 123 4567"), "+966501234567");
  assert.equal(toE164("US", "(415) 555-0100"), "+14155550100");
  assert.equal(toE164("PK", "+966501234567"), "+966501234567");
  for (const input of ["", "abc", "0211234567", "300123456", "30012345678", "+0300123456"]) assert.equal(toE164("PK", input), null, input);
  for (const code of countryCodes) assert.match(dialCodes[code] ?? "", /^[1-9]\d{0,3}$/, code);
});

test("university emails match by domain ending only", () => {
  const suffixes = [".edu.pk", ".edu"];
  for (const ok of ["a@neduet.edu.pk", "A@MIT.EDU", "a@cs.nu.edu.pk"]) assert.equal(isUniversityEmail(ok, suffixes), true, ok);
  for (const no of ["a@gmail.com", "a@fakeedu.pk", "a.edu.pk@gmail.com", "a@x.edu.pk.evil.com", "x.edu", ""]) {
    assert.equal(isUniversityEmail(no, suffixes), false, no);
  }
});

test("student ID files are identified by content, and paths can't be forged", () => {
  assert.equal(sniffFileType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), "jpg");
  assert.equal(sniffFileType(new TextEncoder().encode("%PDF-1.7")), "pdf");
  assert.equal(sniffFileType(new TextEncoder().encode("<html>")), null);
  assert.match("pending/123e4567-e89b-42d3-a456-426614174000.png", STUDENT_ID_PATH);
  for (const path of ["pending/../x.png", "other/123e4567-e89b-42d3-a456-426614174000.png", "pending/a.png"]) {
    assert.doesNotMatch(path, STUDENT_ID_PATH);
  }
  assert.equal(studentIdUploadSchema.safeParse({ type: "image/png", size: 5 * 1024 * 1024 }).success, true);
  assert.equal(studentIdUploadSchema.safeParse({ type: "image/png", size: 5 * 1024 * 1024 + 1 }).success, false);
  assert.equal(studentIdUploadSchema.safeParse({ type: "image/svg+xml", size: 10 }).success, false);
});

test("codes are upper-cased; money and apply links format correctly", () => {
  assert.equal(quoteSchema.parse({ program: "students", country: "PK", code: " grp-1 " }).code, "GRP-1");
  assert.equal(formatMoney("PKR", 14999), "PKR 14,999");
  assert.equal(formatMoney("USD", 1234567.5), "USD 1,234,567.50");
  assert.equal(applyHrefFor("ai-for-professionals"), "/apply?program=professionals");
  assert.equal(applyHrefFor("prompt-engineering"), "/courses/prompt-engineering#apply");
});
