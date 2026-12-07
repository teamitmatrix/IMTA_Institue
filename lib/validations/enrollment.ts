import * as z from "zod/mini";
import { toE164 } from "@/data/dial-codes";
import { regionFor } from "@/lib/enrollment/pricing";
import { programSlugs } from "@/types/enrollment";
import { countryField, emailField, nameField, optionalMessage, optionalText, spamTrapFields } from "@/lib/validations/shared";
import { countryCodes } from "@/data/countries";

/** Values match the database check constraint on applications.profile_type. */
export const profileTypes = [
  { value: "working_professional", label: "Working professional" },
  { value: "job_seeker", label: "Job seeker" },
  { value: "manager", label: "Manager / team lead" },
  { value: "business_owner", label: "Business owner" },
  { value: "other", label: "Other" },
] as const;

export const hearAboutOptions = ["LinkedIn", "Instagram", "WhatsApp", "Friend", "University", "Masterclass", "Other"] as const;

/** Student ID uploads (Build Spec field 10). */
export const STUDENT_ID_MAX_BYTES = 5 * 1024 * 1024;
export const studentIdTypes = { "image/jpeg": "jpg", "image/png": "png", "application/pdf": "pdf" } as const;
export type StudentIdType = keyof typeof studentIdTypes;

/** An optional choice: "", null (unselected radio) and undefined all mean "not chosen". */
const optionalEnum = <const T extends readonly [string, ...string[]]>(values: T) =>
  z.pipe(
    z.nullish(z.union([z.literal(""), z.enum(values)])),
    z.transform((value) => (value ? (value as T[number]) : undefined)),
  );

const utmField = z.optional(z.string().check(z.trim(), z.maxLength(150)));

type Conditional = {
  program?: string;
  country?: string;
  isScholarship?: boolean;
  profileType?: string | null;
  university?: string;
  scholarshipReference?: string;
  paymentMethod?: string | null;
};

/** The scholarship box only counts for students in Pakistan. */
export function isScholarshipRequest(v: Conditional): boolean {
  return v.program === "students" && v.country === "PK" && v.isScholarship === true;
}

export function needsPaymentMethod(v: Conditional): boolean {
  return v.country !== undefined && v.country !== "" && regionFor(v.country) === "PK" && !isScholarshipRequest(v);
}

/** A rule that depends on other answers; runs even when other fields have errors, so all errors show at once. */
const rule = (path: string, error: string, valid: (v: Conditional) => boolean) =>
  z.refine<Conditional>((v) => valid(v), { path: [path], error, when: () => true });

export const enrollmentSchema = z
  .object({
    program: z.enum(programSlugs, { error: "Please choose a program." }),
    fullName: nameField("your full name", 2, 80),
    email: emailField,
    whatsappCountry: z.enum(countryCodes, { error: "Please choose a country code." }),
    whatsappNumber: z.string({ error: "Please enter your WhatsApp number." }).check(
      z.trim(),
      z.minLength(1, { error: "Please enter your WhatsApp number." }),
      z.maxLength(30, { error: "Please enter a valid WhatsApp number." }),
    ),
    country: countryField,
    profileType: optionalEnum(["working_professional", "job_seeker", "manager", "business_owner", "other"]),
    roleCompany: optionalText(150),
    university: optionalText(150),
    studentIdPath: z.optional(z.string().check(z.maxLength(120))),
    isScholarship: z.boolean(),
    scholarshipReference: optionalText(300),
    scholarshipNote: optionalMessage(500),
    discountCode: z.pipe(
      z.optional(z.string().check(z.trim(), z.toUpperCase(), z.maxLength(32, { error: "That code is too long." }))),
      z.transform((code) => (code ? code : undefined)),
    ),
    paymentMethod: optionalEnum(["bank", "jazzcash", "easypaisa"]),
    source: optionalEnum(hearAboutOptions),
    consentTerms: z.boolean().check(z.refine((v) => v, { error: "Please agree to the Terms and Privacy Policy to apply." })),
    consentWhatsapp: z.boolean(),
    /** The price the applicant saw; the server rejects the submission if it has changed. */
    expectedAmount: z.number(),
    expectedCurrency: z.enum(["PKR", "USD", "SAR"]),
    utmSource: utmField,
    utmMedium: utmField,
    utmCampaign: utmField,
    ...spamTrapFields,
  })
  .check(
    z.refine((v) => !v.whatsappNumber || !v.whatsappCountry || toE164(v.whatsappCountry, v.whatsappNumber) !== null, {
      path: ["whatsappNumber"],
      error: "Please enter a valid WhatsApp number.",
      when: () => true,
    }),
    rule("profileType", "Please choose the option that best describes you.", (v) => v.program !== "professionals" || !!v.profileType),
    rule("university", "Please enter your university.", (v) => v.program !== "students" || !!v.university),
    rule(
      "scholarshipReference",
      "Please name a university office, orphanage or NGO, with a contact.",
      (v) => !isScholarshipRequest(v) || !!v.scholarshipReference,
    ),
    rule("paymentMethod", "Please choose how you'll pay.", (v) => !needsPaymentMethod(v) || !!v.paymentMethod),
  );

export type EnrollmentInput = z.input<typeof enrollmentSchema>;
export type EnrollmentData = z.output<typeof enrollmentSchema>;

/** Live price and code check. */
export const quoteSchema = z.object({
  program: z.enum(programSlugs),
  country: countryField,
  code: z.optional(z.string().check(z.trim(), z.toUpperCase(), z.maxLength(32))),
});

export const studentIdUploadSchema = z.object({
  type: z.enum(["image/jpeg", "image/png", "application/pdf"]),
  size: z.number().check(z.positive(), z.maximum(STUDENT_ID_MAX_BYTES)),
});
