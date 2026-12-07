import { z } from "zod";

/** Validation for the Settings forms. Every value arrives as a string from FormData. */

const text = (max: number) => z.string().trim().max(max);
const optional = (max: number) => text(max).transform((v) => v || null);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date.");
const optionalDate = z.union([z.literal(""), date]).transform((v) => v || null);
const price = z.coerce.number({ error: "Prices must be numbers." }).positive("Prices must be more than zero.").max(10_000_000);
const optionalPrice = z.union([z.literal("").transform(() => undefined), price]);
const whole = (min: number, max: number) => z.coerce.number().int("Use a whole number.").min(min).max(max);
const checkbox = z.string().optional().transform((v) => v === "on");
const url = z.union([z.literal("").transform(() => null), z.url("Links must start with https://.").startsWith("https://", "Links must start with https://.").max(500)]);
const emailOrEmpty = z.union([z.literal("").transform(() => null), z.email("That email isn't valid.").toLowerCase()]);
const list = (value: string) => value.split(/[\n,]/).map((item) => item.trim()).filter(Boolean);

const lower = (early: number | undefined, regular: number) => early === undefined || early <= regular;

export const programForm = z
  .object({
    name: text(120).min(2),
    start_date: date,
    end_date: optionalDate,
    schedule_text: optional(300),
    seat_limit: z.union([z.literal("").transform(() => null), whole(1, 100_000)]),
    scholarship_limit: whole(0, 10_000),
    is_open: checkbox,
    early_until: optionalDate,
    pk_regular: price,
    pk_early: optionalPrice,
    pk_group: optionalPrice,
    usd_regular: price,
    usd_early: optionalPrice,
    sar_regular: optionalPrice,
    sar_early: optionalPrice,
  })
  .refine((v) => lower(v.pk_early, v.pk_regular) && lower(v.pk_group, v.pk_regular) && lower(v.usd_early, v.usd_regular), "Early-bird and group prices can't be above the regular price.")
  .refine((v) => v.sar_early === undefined || (v.sar_regular !== undefined && v.sar_early <= v.sar_regular), "The SAR early-bird price needs a higher regular SAR price.")
  .refine((v) => !v.end_date || v.end_date >= v.start_date, "The end date must be after the start date.")
  .transform((v) => ({
    name: v.name,
    start_date: v.start_date,
    end_date: v.end_date,
    schedule_text: v.schedule_text,
    seat_limit: v.seat_limit,
    scholarship_limit: v.scholarship_limit,
    is_open: v.is_open,
    early_bird_ends_at: v.early_until ? endOfPakistanDay(v.early_until) : null,
    prices: {
      PK: tier(v.pk_regular, v.pk_early, v.pk_group),
      INTL: { USD: tier(v.usd_regular, v.usd_early), ...(v.sar_regular ? { SAR: tier(v.sar_regular, v.sar_early) } : {}) },
    },
  }));

/** JSON without undefined values. */
function tier(regular: number, early?: number, group?: number) {
  return { regular, ...(early === undefined ? {} : { early }), ...(group === undefined ? {} : { group }) };
}

/** The last early-bird day is included, Pakistan time (UTC+5, no DST). */
export function endOfPakistanDay(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00+05:00`) + 86_400_000).toISOString();
}

export const accountForm = z.object({
  method: z.enum(["bank", "jazzcash", "easypaisa"]),
  account_title: text(120).min(2, "Enter the account title."),
  account_number: text(60).min(4, "Enter the account number."),
  bank_name: optional(120),
  instructions: optional(500),
  receiver_names: z.string().transform(list),
  receiver_last4: z.string().transform(list).pipe(z.array(z.string().regex(/^\d{4}$/, "Last 4 must be 4 digits each."))),
  is_active: checkbox,
});

export const linksForm = z.object({
  professionals_zoom: url,
  professionals_community: url,
  students_zoom: url,
  students_community: url,
  setup_checklist: z.string().max(2000).transform((v) => v.split("\n").map((line) => line.trim()).filter(Boolean)),
});

const hours = whole(1, 720);
export const generalForm = z
  .object({
    payment_reminder_hours: hours,
    payment_expiry_hours: hours,
    review_alert_hours: hours,
    student_email_suffixes: z.string().transform(list).pipe(z.array(z.string().regex(/^\.[a-z0-9.-]+$/, "Email endings must start with a dot, e.g. .edu.pk")).min(1)),
    notification_email: emailOrEmpty,
    team_inquiry_email: emailOrEmpty,
    admin_alert_numbers: z.string().transform(list).pipe(z.array(z.string().regex(/^\+[1-9]\d{6,14}$/, "Numbers must look like +923001234567."))),
    whatsapp_enabled: checkbox,
    applications_open: checkbox,
    corporate_inquiries_open: checkbox,
  })
  .refine((v) => v.payment_reminder_hours < v.payment_expiry_hours, "The reminder must come before the expiry.");

export const codeForm = z
  .object({
    code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{3,32}$/, "Codes use 3 to 32 letters, numbers or dashes."),
    kind: z.enum(["group", "referral"]),
    program_id: z.union([z.literal("").transform(() => null), z.uuid()]),
    type: z.enum(["group_price", "percent", "amount"]),
    value: optionalPrice,
    currency: z.union([z.literal("").transform(() => null), z.enum(["PKR", "USD", "SAR"])]),
    max_uses: z.union([z.literal("").transform(() => null), whole(1, 100_000)]),
    expires_on: optionalDate,
  })
  .refine((v) => v.type !== "percent" || (v.value !== undefined && v.value >= 1 && v.value <= 99), "Percent codes need a value from 1 to 99.")
  .refine((v) => v.type !== "amount" || (v.value !== undefined && v.currency !== null), "Amount codes need a value and a currency.")
  .transform((v) => ({
    code: v.code,
    kind: v.kind,
    program_id: v.program_id,
    type: v.type,
    value: v.type === "group_price" ? null : (v.value ?? null),
    currency: v.type === "amount" ? v.currency : null,
    max_uses: v.max_uses,
    expires_at: v.expires_on ? endOfPakistanDay(v.expires_on) : null,
  }));

export const sessionForm = z
  .object({
    program_id: z.uuid("Choose a program."),
    type: z.enum(["orientation", "class"]),
    number: whole(1, 500),
    title: text(200).min(1, "Enter a title."),
    starts: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Enter the date and time."),
    duration_minutes: whole(5, 600),
  })
  .transform(({ starts, ...rest }) => ({ ...rest, starts_at: new Date(`${starts}:00+05:00`).toISOString() }));

export const staffForm = z.object({
  email: z.email("That email isn't valid.").toLowerCase(),
  role: z.enum(["admin", "coordinator"]),
});

/** First problem, as a sentence for the form. */
export function firstIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  const field = issue?.path[0] ? `${String(issue.path[0]).replaceAll("_", " ")}: ` : "";
  return `${field}${issue?.message ?? "Please check the form."}`;
}

const phoneOrEmpty = z.union([
  z.literal("").transform(() => null),
  z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s()-]/g, ""))
    .pipe(z.string().regex(/^\+[1-9]\d{6,14}$/, "Write the WhatsApp number with the country code, e.g. +923001234567.")),
]);

export const teacherForm = z.object({
  full_name: text(80).min(2, "Enter the teacher's name."),
  email: emailOrEmpty,
  whatsapp_e164: phoneOrEmpty,
  expertise: optional(300),
  availability: optional(300),
  max_students: z.union([z.literal("").transform(() => null), whole(1, 1000)]),
  notes: optional(1000),
  is_available: checkbox,
});
