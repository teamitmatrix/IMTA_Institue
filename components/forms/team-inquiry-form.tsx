"use client";

import { useId, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle, Send } from "lucide-react";
import { teamFormats, teamInquirySchema, teamSizes, teamTimelines, type TeamInquiryData, type TeamInquiryInput } from "@/lib/validations/team-inquiry";
import { submitTeamInquiry } from "@/lib/actions/submit-team-inquiry";
import { readUtm } from "@/lib/utils/utm";
import { Button } from "@/components/ui/button";
import { Field, controlClasses } from "@/components/forms/field";
import { ChoiceGroup, CountryOptions, Honeypot, LegalNote, ServerError, SuccessPanel, useFormStartedAt } from "@/components/forms/form-parts";
import { SelectField } from "@/components/forms/enrollment-parts";

const fieldNames = ["companyName", "workEmail", "teamSize", "format", "country", "timeline", "message"] as const;
type FieldName = (typeof fieldNames)[number];

const emptyValues = (): TeamInquiryInput => ({
  companyName: "",
  workEmail: "",
  teamSize: "" as unknown as TeamInquiryInput["teamSize"],
  format: "" as unknown as TeamInquiryInput["format"],
  country: "",
  timeline: "" as unknown as TeamInquiryInput["timeline"],
  message: "",
  website: "",
  startedAt: 0,
});

/** Team-training quote form (Fix List item 18): a separate flow from student applications. */
export function TeamInquiryForm() {
  const [isPending, startTransition] = useTransition();
  const uid = useId();
  const fid = (name: string) => `${uid}-${name}`;
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    reset,
    control,
    formState: { errors },
  } = useForm<TeamInquiryInput, unknown, TeamInquiryData>({
    resolver: zodResolver(teamInquirySchema),
    mode: "onTouched",
    defaultValues: emptyValues(),
  });

  useFormStartedAt(setValue);
  const format = useWatch({ control, name: "format" });

  const onSubmit = (values: TeamInquiryData) => {
    setServerError(null);
    startTransition(async () => {
      const result = await submitTeamInquiry({ ...values, ...readUtm() }).catch(() => null);
      if (result?.ok) {
        setSubmitted(true);
        return;
      }
      setServerError(result?.message ?? "We couldn't reach the server. Please check your connection and try again.");
      for (const name of fieldNames) {
        const message = result?.fieldErrors?.[name]?.[0];
        if (message) setError(name, { type: "server", message });
      }
    });
  };

  if (submitted) {
    return (
      <SuccessPanel
        title="Request received"
        actionLabel="Send another request"
        onAction={() => {
          reset({ ...emptyValues(), startedAt: Date.now() });
          setSubmitted(false);
        }}
      >
        <p>Thank you. Our team will contact you within one business day to discuss your team&apos;s training.</p>
      </SuccessPanel>
    );
  }

  const a11y = (name: FieldName) => ({
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `${fid(name)}-error` : undefined,
  });
  const prompt = (
    <option value="" disabled>
      Select…
    </option>
  );

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      {serverError ? <ServerError id={fid("server-error")} message={serverError} /> : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id={fid("companyName")} label="Company name" error={errors.companyName?.message}>
          <input id={fid("companyName")} type="text" autoComplete="organization" className={controlClasses} {...a11y("companyName")} {...register("companyName")} />
        </Field>
        <Field id={fid("workEmail")} label="Work email" error={errors.workEmail?.message}>
          <input id={fid("workEmail")} type="email" inputMode="email" autoComplete="email" className={controlClasses} {...a11y("workEmail")} {...register("workEmail")} />
        </Field>
        <SelectField id={fid("teamSize")} label="Team size" error={errors.teamSize?.message} {...a11y("teamSize")} {...register("teamSize")}>
          {prompt}
          {teamSizes.map((size) => (
            <option key={size} value={size}>
              {size} people
            </option>
          ))}
        </SelectField>
        <SelectField id={fid("country")} label="Country" error={errors.country?.message} autoComplete="country" {...a11y("country")} {...register("country")}>
          <CountryOptions />
        </SelectField>
      </div>

      <ChoiceGroup
        legend="Preferred format"
        type="radio"
        options={teamFormats}
        register={register("format")}
        selected={format ? [format] : []}
        error={errors.format?.message}
        errorId={fid("format-error")}
      />

      <SelectField id={fid("timeline")} label="Timeline" error={errors.timeline?.message} {...a11y("timeline")} {...register("timeline")}>
        {prompt}
        {teamTimelines.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </SelectField>

      <Field id={fid("message")} label="Notes (optional)" error={errors.message?.message}>
        <textarea
          id={fid("message")}
          rows={4}
          maxLength={2000}
          placeholder="Departments, tools you use, goals"
          className={`${controlClasses} h-auto min-h-28 resize-y py-3`}
          {...a11y("message")}
          {...register("message")}
        />
      </Field>

      <Honeypot id={fid("website")} register={register("website")} />

      <Button type="submit" size="lg" fullWidth disabled={isPending} aria-busy={isPending || undefined}>
        {isPending ? (
          <>
            <LoaderCircle aria-hidden className="size-4 animate-spin" />
            Sending…
          </>
        ) : (
          <>
            Send training request
            <Send aria-hidden className="size-4" />
          </>
        )}
      </Button>
      <LegalNote>We&apos;ll only use your details to respond to this request.</LegalNote>
    </form>
  );
}
