import * as z from "zod/mini";
import { countryField, emailField, nameField, optionalMessage, spamTrapFields } from "@/lib/validations/shared";

export const teamSizes = ["1-10", "11-50", "51-200", "200+"] as const;

export const teamFormats = [
  { value: "online", label: "Online" },
  { value: "on_site", label: "On-site" },
] as const;

/** Stored as text, so the list can change without a migration. */
export const teamTimelines = ["As soon as possible", "Within 1 month", "1–3 months", "More than 3 months", "Not sure yet"] as const;

const utmField = z.optional(z.string().check(z.trim(), z.maxLength(150)));

/** Team-training quote form (Fix List item 18). */
export const teamInquirySchema = z.object({
  companyName: nameField("your company name", 2, 150),
  workEmail: emailField,
  teamSize: z.enum(teamSizes, { error: "Please choose your team size." }),
  format: z.enum(["online", "on_site"], { error: "Please choose a format." }),
  country: countryField,
  timeline: z.enum(teamTimelines, { error: "Please choose a timeline." }),
  message: optionalMessage(2000),
  utmSource: utmField,
  utmMedium: utmField,
  utmCampaign: utmField,
  ...spamTrapFields,
});

export type TeamInquiryInput = z.input<typeof teamInquirySchema>;
export type TeamInquiryData = z.output<typeof teamInquirySchema>;
