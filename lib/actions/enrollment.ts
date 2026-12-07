"use server";

import { randomUUID } from "node:crypto";
import { after } from "next/server";
import * as z from "zod/mini";
import { toE164 } from "@/data/dial-codes";
import type { ApplicationStatus } from "@/types/enrollment";
import type { ActionResult } from "@/lib/utils/action-result";
import { contactFallback, mapDbError, readBooleanSetting, runSafely } from "@/lib/actions/shared";
import { readDiscountCode } from "@/lib/data/discount-codes";
import { readEnrollmentSettings } from "@/lib/data/enrollment-settings";
import { readProgram } from "@/lib/data/programs";
import { isUniversityEmail } from "@/lib/enrollment/eligibility";
import { formatMoney } from "@/lib/enrollment/money";
import { notifyAdmin, notifyStudent } from "@/lib/notifications/student";
import { startCheckout } from "@/lib/payments/stripe";
import { quotePrice, type Quote } from "@/lib/enrollment/pricing";
import { checkStudentId, STUDENT_ID_BUCKET } from "@/lib/enrollment/student-id";
import { isSupabaseAdminConfigured } from "@/lib/env/server";
import { rateLimit } from "@/lib/security/rate-limit";
import { getRequestMeta } from "@/lib/security/request";
import { checkSpamTraps } from "@/lib/security/spam";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  enrollmentSchema,
  isScholarshipRequest,
  quoteSchema,
  studentIdTypes,
  studentIdUploadSchema,
} from "@/lib/validations/enrollment";

const tooMany = "Too many attempts. Please wait a while and try again.";
const unavailable = `We couldn't take applications right now. ${contactFallback}`;

export type EnrollmentOutcome =
  | { kind: "pay"; payPath: string; publicRef: string; isDuplicate: boolean }
  /** Straight to Stripe Checkout. */
  | { kind: "checkout"; url: string }
  | { kind: "scholarship" }
  | { kind: "waitlisted" }
  | { kind: "existing" }
  | { kind: "received" };

/** Live price, with an optional code. `codeValid` is null when no code was sent. */
export async function quoteEnrollment(
  input: unknown,
): Promise<ActionResult<{ quote: Quote; codeValid: boolean | null }>> {
  return runSafely("quote", async () => {
    const parsed = quoteSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: "Please choose a program and country first." };
    const { program: slug, country, code } = parsed.data;

    if (code) {
      const { ipHash } = await getRequestMeta();
      // Slows down guessing codes.
      if (!(await rateLimit(`code:ip:${ipHash.slice(0, 40)}`, 20, 600))) return { ok: false, message: tooMany };
    }

    const program = await readProgram(slug);
    if (!program || !isSupabaseAdminConfigured()) return { ok: false, message: "We couldn't check the price right now." };
    const discount = code ? await readDiscountCode(code, program) : null;
    const quote = quotePrice(program, country, new Date(), discount);
    return { ok: true, data: { quote, codeValid: code ? quote.discountApplied : null } };
  });
}

/** One-time link for uploading a student ID straight to the private bucket. */
export async function createStudentIdUpload(input: unknown): Promise<ActionResult<{ path: string; token: string }>> {
  return runSafely("student-id", async () => {
    const parsed = studentIdUploadSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: "Please choose a JPG, PNG or PDF up to 5 MB." };
    const { ipHash } = await getRequestMeta();
    if (!(await rateLimit(`student-id:ip:${ipHash.slice(0, 40)}`, 10, 3600))) return { ok: false, message: tooMany };
    if (!isSupabaseAdminConfigured()) return { ok: false, message: unavailable };

    const path = `pending/${randomUUID()}.${studentIdTypes[parsed.data.type]}`;
    const { data, error } = await createAdminClient().storage.from(STUDENT_ID_BUCKET).createSignedUploadUrl(path);
    if (error || !data) {
      console.error("[student-id] signed upload failed:", error?.message);
      return { ok: false, message: `We couldn't upload your student ID. ${contactFallback}` };
    }
    return { ok: true, data: { path, token: data.token } };
  });
}

/** Enrolment form handler. The browser is never trusted: everything is checked again here. */
export async function submitEnrollment(input: unknown): Promise<ActionResult<EnrollmentOutcome>> {
  return runSafely("enroll", () => handle(input));
}

async function handle(input: unknown): Promise<ActionResult<EnrollmentOutcome>> {
  const parsed = enrollmentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Please check the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }
  const data = parsed.data;

  const verdict = checkSpamTraps(data);
  if (verdict.spam) {
    // Rejected: nothing is stored. The neutral reply doesn't tell bots which field is the trap.
    if (verdict.reason === "honeypot") return { ok: true, data: { kind: "received" } };
    return {
      ok: false,
      message:
        verdict.reason === "too-fast"
          ? "That was quick! Please review your details and submit again."
          : "This form has expired. Please refresh the page and try again.",
    };
  }

  const meta = await getRequestMeta();
  if (!(await rateLimit(`enroll:ip:${meta.ipHash.slice(0, 40)}`, 5, 3600))) return { ok: false, message: tooMany };

  if (!isSupabaseAdminConfigured()) return { ok: false, message: unavailable };
  if (!(await readBooleanSetting("applications_open", true))) {
    return { ok: false, message: `Applications are paused right now. ${contactFallback}` };
  }

  const [program, settings] = await Promise.all([readProgram(data.program), readEnrollmentSettings()]);
  if (!program?.id) return { ok: false, message: unavailable };
  if (!program.isOpen) return closed();

  // Price: always recomputed; the applicant must have seen the same number.
  const scholarship = isScholarshipRequest(data);
  const discount = data.discountCode && !scholarship ? await readDiscountCode(data.discountCode, program) : null;
  const quote = quotePrice(program, data.country, new Date(), discount);
  if (data.discountCode && !scholarship && !quote.discountApplied) return invalidCode();
  if (!scholarship && (quote.amount !== data.expectedAmount || quote.currency !== data.expectedCurrency)) {
    return {
      ok: false,
      message: `The price is now ${formatMoney(quote.currency, quote.amount)}. Please check it and submit again.`,
      fieldErrors: { price: ["changed"] },
    };
  }

  const isStudent = data.program === "students";
  const emailProof = isStudent && isUniversityEmail(data.email, settings.studentEmailSuffixes);
  let studentIdPath: string | null = null;
  if (isStudent && !emailProof) {
    const problem = await checkStudentId(data.studentIdPath);
    if (problem) return { ok: false, message: "Please check the highlighted fields.", fieldErrors: { studentIdPath: [problem] } };
    studentIdPath = data.studentIdPath ?? null;
  }

  const { data: rows, error } = await createAdminClient().rpc("create_application", {
    p: {
      program_id: program.id,
      full_name: data.fullName,
      email: data.email,
      whatsapp_e164: toE164(data.whatsappCountry, data.whatsappNumber),
      country_code: data.country,
      profile_type: isStudent ? null : data.profileType,
      role_company: isStudent ? null : data.roleCompany,
      university: isStudent ? data.university : null,
      student_proof_type: !isStudent ? null : emailProof ? "email" : "id_upload",
      student_id_path: studentIdPath,
      is_scholarship: scholarship,
      scholarship_reference: scholarship ? data.scholarshipReference : null,
      scholarship_note: scholarship ? data.scholarshipNote : null,
      payment_method: scholarship ? "none" : quote.region === "PK" ? data.paymentMethod : "stripe",
      price_amount: scholarship ? 0 : quote.amount,
      price_currency: quote.currency,
      discount_code: quote.discountApplied ? data.discountCode : null,
      source: data.source,
      utm_source: data.utmSource,
      utm_medium: data.utmMedium,
      utm_campaign: data.utmCampaign,
      consent_terms: data.consentTerms,
      consent_whatsapp_updates: data.consentWhatsapp,
      source_path: meta.sourcePath,
      user_agent: meta.userAgent,
      ip_hash: meta.ipHash,
    },
  });

  if (error) {
    if (error.code === "IM004") return closed();
    if (error.code === "IM005") return invalidCode();
    return mapDbError(error, "enroll");
  }
  const row = rows?.[0];
  if (!row) return { ok: false, message: unavailable };

  // A duplicate's upload is not needed: the existing application keeps its own.
  if (row.is_duplicate && studentIdPath) await createAdminClient().storage.from(STUDENT_ID_BUCKET).remove([studentIdPath]);

  if (!row.is_duplicate) {
    if (row.status === "scholarship_review") {
      after(() =>
        Promise.all([
          notifyStudent(row.application_id, "scholarship_received"),
          notifyAdmin(row.application_id, "admin_scholarship_request"),
        ]),
      );
    }
    if (row.status === "submitted" && quote.region === "PK") after(() => notifyStudent(row.application_id, "application_received_pk"));
  }
  if (row.status === "submitted" && quote.region === "INTL") {
    const checkout = await startCheckout(row.application_id);
    // Otherwise the payment page offers the card button.
    if (checkout.kind === "redirect") return { ok: true, data: { kind: "checkout", url: checkout.url } };
  }
  return { ok: true, data: outcomeFor(row.status, row.token, row.public_ref, row.is_duplicate) };
}

function outcomeFor(status: ApplicationStatus, token: string, publicRef: string, isDuplicate: boolean): EnrollmentOutcome {
  if (status === "waitlisted") return { kind: "waitlisted" };
  if (!isDuplicate && status === "scholarship_review") return { kind: "scholarship" };
  // A neutral answer for applications with nothing left to pay: it must not
  // reveal to someone else that they were confirmed or asked for a scholarship.
  if (isDuplicate && (status === "scholarship_review" || status === "confirmed")) return { kind: "existing" };
  return { kind: "pay", payPath: `/pay/${token}`, publicRef, isDuplicate };
}

function closed(): ActionResult<EnrollmentOutcome> {
  return { ok: false, message: "Enrolment for this program is closed.", fieldErrors: { program: ["Enrolment is closed for this program."] } };
}

function invalidCode(): ActionResult<EnrollmentOutcome> {
  return { ok: false, message: "Please check the highlighted fields.", fieldErrors: { discountCode: ["This code isn't valid for this program."] } };
}
