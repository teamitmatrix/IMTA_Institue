"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle, Send } from "lucide-react";
import { paymentMethods } from "@/data/programs";
import { universitySuggestions } from "@/data/universities";
import { createStudentIdUpload, quoteEnrollment, submitEnrollment, type EnrollmentOutcome } from "@/lib/actions/enrollment";
import type { EnrollmentFormData } from "@/lib/data/enrollment-form";
import { isUniversityEmail } from "@/lib/enrollment/eligibility";
import { formatMoney } from "@/lib/enrollment/money";
import { quotePrice, regionFor, type Quote } from "@/lib/enrollment/pricing";
import { readUtm } from "@/lib/utils/utm";
import {
  enrollmentSchema,
  hearAboutOptions,
  isScholarshipRequest,
  needsPaymentMethod,
  profileTypes,
  STUDENT_ID_MAX_BYTES,
  studentIdTypes,
  type EnrollmentData,
  type EnrollmentInput,
} from "@/lib/validations/enrollment";
import { programSlugs, type ProgramSlug } from "@/types/enrollment";
import { Button } from "@/components/ui/button";
import { Field, controlClasses } from "@/components/forms/field";
import { ChoiceGroup, CountryOptions, Honeypot, ServerError, SuccessPanel, useFormStartedAt } from "@/components/forms/form-parts";
import { CheckboxField, NewTabLink, PhoneField, ProgramPicker, SelectField } from "@/components/forms/enrollment-parts";

const serverFields = [
  "program",
  "fullName",
  "email",
  "whatsappNumber",
  "country",
  "profileType",
  "roleCompany",
  "university",
  "studentIdPath",
  "scholarshipReference",
  "scholarshipNote",
  "discountCode",
  "paymentMethod",
  "source",
  "consentTerms",
] as const;

type CodeState = { key: string; quote: Quote | null; message: string | null };

/** Programs, conditional fields and live price (Build Spec: "Enrolment form"). */
export function EnrollmentForm({ data, defaultProgram = "professionals" }: { data: EnrollmentFormData; defaultProgram?: ProgramSlug }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  // Unique per instance: Cache Components keeps hidden routes in the DOM.
  const uid = useId();
  const fid = (name: string) => `${uid}-${name}`;
  const [serverError, setServerError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<EnrollmentOutcome | null>(null);
  const [studentId, setStudentId] = useState<File | null>(null);
  const [code, setCode] = useState<CodeState | null>(null);
  /** Set when the server reports a newer price than this page was rendered with. */
  const [liveQuote, setLiveQuote] = useState<{ key: string; quote: Quote } | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  const emptyValues = (): EnrollmentInput => ({
    program: defaultProgram,
    fullName: "",
    email: "",
    whatsappCountry: "PK",
    whatsappNumber: "",
    country: "",
    profileType: "",
    roleCompany: "",
    university: "",
    isScholarship: false,
    scholarshipReference: "",
    scholarshipNote: "",
    discountCode: "",
    paymentMethod: "",
    source: "",
    consentTerms: false,
    consentWhatsapp: false,
    expectedAmount: 0,
    expectedCurrency: "PKR",
    website: "",
    startedAt: 0,
  });

  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    setValue,
    reset,
    control,
    formState: { errors },
  } = useForm<EnrollmentInput, unknown, EnrollmentData>({
    resolver: zodResolver(enrollmentSchema),
    mode: "onTouched",
    defaultValues: emptyValues(),
  });

  useFormStartedAt(setValue);

  // Preselect from ?program=<slug>. Read on mount so the form stays in the static HTML.
  useEffect(() => {
    const slug = new URLSearchParams(window.location.search).get("program");
    const match = programSlugs.find((s) => s === slug);
    if (match) setValue("program", match);
  }, [setValue]);

  const [programSlug, country, email, isScholarship, discountCode, paymentMethod, startedAt, note] = useWatch({
    control,
    name: ["program", "country", "email", "isScholarship", "discountCode", "paymentMethod", "startedAt", "scholarshipNote"],
  });

  const program = data.programs.find((p) => p.slug === programSlug) ?? data.programs[0];
  const isStudent = program.slug === "students";
  const isPakistan = country === "PK";
  const scholarship = isScholarshipRequest({ program: programSlug, country, isScholarship });
  const payInPakistan = needsPaymentMethod({ program: programSlug, country, isScholarship });
  const emailIsProof = isStudent && isUniversityEmail(email ?? "", data.studentEmailSuffixes);
  const enteredCode = (discountCode ?? "").trim().toUpperCase();

  // ── Price ────────────────────────────────────────────────────────────────
  const now = new Date(startedAt || data.renderedAt);
  const priceKey = `${program.slug}|${country}|${enteredCode}`;
  const codeState = enteredCode && code?.key === priceKey ? code : null;
  const quote: Quote | null = !country
    ? null
    : (codeState?.quote ?? (liveQuote?.key === priceKey ? liveQuote.quote : quotePrice(program, country, now)));

  // Live code check, once typing pauses.
  useEffect(() => {
    if (!enteredCode || !country || scholarship) return;
    const key = `${program.slug}|${country}|${enteredCode}`;
    let stale = false;
    const timer = setTimeout(async () => {
      const result = await quoteEnrollment({ program: program.slug, country, code: enteredCode }).catch(() => null);
      if (stale) return;
      if (!result?.ok) setCode({ key, quote: null, message: result?.message ?? "We couldn't check that code. Please try again." });
      else if (!result.data.codeValid) setCode({ key, quote: null, message: "This code isn't valid for this program." });
      else {
        clearErrors("discountCode");
        setCode({ key, quote: result.data.quote, message: null });
      }
    }, 500);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [enteredCode, country, scholarship, program.slug, clearErrors]);

  // ── Submit ───────────────────────────────────────────────────────────────
  // The button is far below the error message on a phone.
  useEffect(() => {
    if (serverError) errorRef.current?.scrollIntoView({ block: "center" });
  }, [serverError]);

  async function uploadStudentId(file: File): Promise<string | null> {
    const result = await createStudentIdUpload({ type: file.type, size: file.size });
    if (!result.ok) {
      setError("studentIdPath", { type: "server", message: result.message });
      return null;
    }
    const { createClient } = await import("@/lib/supabase/client");
    const { error } = await createClient()
      .storage.from("student-ids")
      .uploadToSignedUrl(result.data.path, result.data.token, file, { contentType: file.type });
    if (!error) return result.data.path;
    setError("studentIdPath", { type: "server", message: "The upload didn't finish. Please try again." });
    return null;
  }

  const onSubmit = (values: EnrollmentData) => {
    setServerError(null);
    if (!quote) return;
    if (isStudent && !emailIsProof && !studentId) {
      setError("studentIdPath", { type: "required", message: "Please upload your student ID, or use your university email above." });
      document.getElementById(fid("studentIdPath"))?.focus();
      return;
    }

    startTransition(async () => {
      try {
        let studentIdPath: string | undefined;
        if (isStudent && !emailIsProof && studentId) {
          const path = await uploadStudentId(studentId);
          if (!path) return;
          studentIdPath = path;
        }

        const result = await submitEnrollment({
          ...values,
          ...readUtm(),
          studentIdPath,
          expectedAmount: quote.amount,
          expectedCurrency: quote.currency,
        });

        if (result.ok) {
          if (result.data.kind === "checkout") window.location.assign(result.data.url);
          else if (result.data.kind === "pay") router.push(result.data.payPath);
          else setOutcome(result.data);
          return;
        }

        if (result.fieldErrors?.price) {
          const fresh = await quoteEnrollment({ program: values.program, country: values.country, code: values.discountCode });
          if (fresh.ok) {
            if (values.discountCode) setCode({ key: priceKey, quote: fresh.data.quote, message: null });
            else setLiveQuote({ key: priceKey, quote: fresh.data.quote });
          }
        }
        setServerError(result.message);
        for (const name of serverFields) {
          const message = result.fieldErrors?.[name]?.[0];
          if (message) setError(name, { type: "server", message });
        }
      } catch {
        setServerError("We couldn't reach the server. Please check your connection and try again.");
      }
    });
  };

  if (outcome) {
    const text = {
      scholarship: ["Request received", "Thank you, we'll review your request within 48 hours."],
      waitlisted: ["You're on the waitlist", "This program is full right now. We'll contact you if a seat opens."],
      existing: ["You've already applied", "We already have an application for this program with these details. We'll contact you about it."],
      received: ["Application received", "Thank you."],
      pay: ["Application received", "Taking you to your payment page…"],
      checkout: ["Application received", "Taking you to secure card payment…"],
    }[outcome.kind];
    return (
      <SuccessPanel
        title={text[0]}
        actionLabel="Submit another application"
        onAction={() => {
          reset({ ...emptyValues(), startedAt: Date.now() });
          setStudentId(null);
          setCode(null);
          setOutcome(null);
        }}
      >
        <p>{text[1]}</p>
      </SuccessPanel>
    );
  }

  const a11y = (name: (typeof serverFields)[number], hint = false) => ({
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `${fid(name)}-error` : hint ? `${fid(name)}-hint` : undefined,
  });

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      <div ref={errorRef}>{serverError ? <ServerError id={fid("server-error")} message={serverError} /> : null}</div>

      <ProgramPicker
        programs={data.programs}
        selected={program.slug}
        country={country}
        now={now}
        register={register("program")}
        error={errors.program?.message}
        errorId={fid("program-error")}
      />

      <Field id={fid("fullName")} label="Full name" error={errors.fullName?.message} hint="Printed on your certificate, so please write it as it should appear.">
        <input id={fid("fullName")} type="text" autoComplete="name" maxLength={80} className={controlClasses} {...a11y("fullName", true)} {...register("fullName")} />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          id={fid("email")}
          label="Email"
          error={errors.email?.message}
          hint={isStudent ? (emailIsProof ? "University email: no student ID needed." : "Use your university email to skip the student ID.") : undefined}
        >
          <input id={fid("email")} type="email" inputMode="email" autoComplete="email" className={controlClasses} {...a11y("email", isStudent)} {...register("email")} />
        </Field>
        <PhoneField
          id={fid("whatsappNumber")}
          error={errors.whatsappNumber?.message}
          codeProps={register("whatsappCountry")}
          numberProps={{ ...a11y("whatsappNumber", true), ...register("whatsappNumber") }}
        />
      </div>

      <SelectField id={fid("country")} label="Country" error={errors.country?.message} autoComplete="country" {...a11y("country")} {...register("country")}>
        <CountryOptions />
      </SelectField>

      {isStudent ? (
        <>
          <Field id={fid("university")} label="University" error={errors.university?.message}>
            <input id={fid("university")} type="text" list={fid("universities")} autoComplete="organization" maxLength={150} className={controlClasses} {...a11y("university")} {...register("university")} />
            <datalist id={fid("universities")}>
              {universitySuggestions.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </Field>

          {emailIsProof ? null : (
            <Field id={fid("studentIdPath")} label="Student ID" error={errors.studentIdPath?.message} hint="JPG, PNG or PDF, up to 5 MB. Only our admissions staff can see it.">
              <input
                id={fid("studentIdPath")}
                type="file"
                accept=".jpg,.jpeg,.png,.pdf"
                className="block w-full rounded-control border border-line-strong bg-surface p-2 text-sm text-ink-muted file:mr-3 file:rounded-md file:border-0 file:bg-brand-soft file:px-3 file:py-2 file:text-sm file:font-semibold file:text-brand-ink"
                {...a11y("studentIdPath", true)}
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  const usable = file !== null && file.type in studentIdTypes && file.size > 0 && file.size <= STUDENT_ID_MAX_BYTES;
                  setStudentId(usable ? file : null);
                  if (file && !usable) setError("studentIdPath", { type: "file", message: "Please choose a JPG, PNG or PDF up to 5 MB." });
                  else clearErrors("studentIdPath");
                }}
              />
            </Field>
          )}

          {isPakistan ? (
            <CheckboxField {...register("isScholarship")}>I&apos;m an orphan and can&apos;t afford the fee</CheckboxField>
          ) : null}

          {scholarship ? (
            <div className="space-y-5 rounded-xl border border-line bg-surface-muted p-5">
              <Field
                id={fid("scholarshipReference")}
                label="Reference for verification"
                error={errors.scholarshipReference?.message}
                hint="A university office, orphanage or NGO, with a phone number or email."
              >
                <input id={fid("scholarshipReference")} type="text" maxLength={300} className={controlClasses} {...a11y("scholarshipReference", true)} {...register("scholarshipReference")} />
              </Field>
              <Field id={fid("scholarshipNote")} label="Short note (optional)" error={errors.scholarshipNote?.message} hint={`${(note ?? "").length} / 500`}>
                <textarea
                  id={fid("scholarshipNote")}
                  rows={3}
                  maxLength={500}
                  className={`${controlClasses} h-auto min-h-24 resize-y py-3`}
                  {...a11y("scholarshipNote", true)}
                  {...register("scholarshipNote")}
                />
              </Field>
              <p className="text-sm text-ink-subtle">Your request is private. Only our admissions staff see it.</p>
            </div>
          ) : null}
        </>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField id={fid("profileType")} label="Which best describes you?" error={errors.profileType?.message} {...a11y("profileType")} {...register("profileType")}>
            <option value="" disabled>
              Select…
            </option>
            {profileTypes.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </SelectField>
          <Field id={fid("roleCompany")} label="Current role / company (optional)" error={errors.roleCompany?.message}>
            <input id={fid("roleCompany")} type="text" maxLength={150} className={controlClasses} {...a11y("roleCompany")} {...register("roleCompany")} />
          </Field>
        </div>
      )}

      {scholarship ? null : (
        <Field
          id={fid("discountCode")}
          label="Group / referral code (optional)"
          error={errors.discountCode?.message ?? codeState?.message ?? undefined}
          hint={enteredCode && !country ? "Choose your country to check the code." : undefined}
        >
          <input
            id={fid("discountCode")}
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            maxLength={32}
            className={`${controlClasses} uppercase placeholder:normal-case`}
            aria-invalid={errors.discountCode || codeState?.message ? true : undefined}
            aria-describedby={errors.discountCode || codeState?.message ? `${fid("discountCode")}-error` : undefined}
            {...register("discountCode")}
          />
        </Field>
      )}

      {payInPakistan ? (
        <ChoiceGroup
          legend="Payment method"
          hint="You'll see the account details after you apply."
          type="radio"
          options={paymentMethods.PK}
          register={register("paymentMethod")}
          selected={paymentMethod ? [paymentMethod] : []}
          error={errors.paymentMethod?.message}
          errorId={fid("paymentMethod-error")}
        />
      ) : null}

      <div aria-live="polite">
        {quote && !scholarship ? (
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-xl bg-brand-soft px-5 py-4">
            <span className="text-sm font-semibold text-brand-ink">
              Your price
              {quote.discountApplied ? " · code applied" : quote.earlyBirdApplied ? " · early bird" : ""}
            </span>
            <span className="text-xl font-semibold text-ink">
              {quote.amount < quote.regular ? (
                <s className="mr-2 text-sm font-normal text-ink-subtle">
                  <span className="sr-only">Regular price </span>
                  {formatMoney(quote.currency, quote.regular)}
                </s>
              ) : null}
              {formatMoney(quote.currency, quote.amount)}
            </span>
            {regionFor(country) === "INTL" ? <span className="w-full text-sm text-ink-muted">Paid by card after you apply.</span> : null}
          </div>
        ) : null}
      </div>

      <SelectField id={fid("source")} label="How did you hear about us? (optional)" error={errors.source?.message} {...a11y("source")} {...register("source")}>
        <option value="">Select…</option>
        {hearAboutOptions.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </SelectField>

      <div className="space-y-3">
        <CheckboxField error={errors.consentTerms?.message} errorId={fid("consentTerms-error")} {...register("consentTerms")}>
          I agree to the <NewTabLink href="/terms">Terms</NewTabLink> and <NewTabLink href="/privacy">Privacy Policy</NewTabLink>
        </CheckboxField>
        <CheckboxField {...register("consentWhatsapp")}>Send me WhatsApp updates about courses (optional)</CheckboxField>
      </div>

      <Honeypot id={fid("website")} register={register("website")} />

      <Button type="submit" size="lg" fullWidth disabled={isPending || !program.isOpen} aria-busy={isPending || undefined}>
        {isPending ? (
          <>
            <LoaderCircle aria-hidden className="size-4 animate-spin" />
            Submitting…
          </>
        ) : (
          <>
            {scholarship ? "Submit request" : "Apply and continue to payment"}
            <Send aria-hidden className="size-4" />
          </>
        )}
      </Button>
      <p className="text-center text-xs text-ink-subtle">
        Looking for another course?{" "}
        <Link href="/courses" className="underline underline-offset-2 hover:text-ink">
          Join its waitlist from the course page
        </Link>
        .
      </p>
    </form>
  );
}
