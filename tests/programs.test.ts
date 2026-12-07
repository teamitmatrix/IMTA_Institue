import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { defaultEnrollmentSettings, defaultPrograms } from "@/data/programs";
import { applicationStatuses, type DiscountCode } from "@/types/enrollment";
import { programFees, programsWithoutCourse } from "@/lib/enrollment/display";
import { parseEnrollmentSettings, parseProgramRow } from "@/lib/enrollment/parse";
import { quotePrice } from "@/lib/enrollment/pricing";
import { allowedNextStatuses, canTransition, seatHoldingStatuses } from "@/lib/enrollment/status";

const { professionals, students } = defaultPrograms;
const early = new Date("2026-12-15T23:59:59+05:00");
const late = new Date("2026-12-16T00:00:00+05:00");
const pay = (...args: Parameters<typeof quotePrice>) => {
  const q = quotePrice(...args);
  return `${q.currency} ${q.amount}`;
};
const code = (overrides: Partial<DiscountCode>): DiscountCode => ({
  code: "TEST",
  kind: "group",
  programSlug: null,
  type: "group_price",
  value: null,
  currency: null,
  expiresAt: null,
  isActive: true,
  ...overrides,
});
const sql = (name: string) => readFileSync(`supabase/migrations/${name}.sql`, "utf8").replace(/\r\n/g, "\n");

test("prices match the Build Spec, early bird through 15 Dec PKT", () => {
  assert.equal(pay(professionals, "PK", early), "PKR 14999");
  assert.equal(pay(professionals, "PK", late), "PKR 19999");
  assert.equal(pay(professionals, "US", early), "USD 149");
  assert.equal(pay(professionals, "AE", late), "USD 199");
  assert.equal(pay(professionals, "SA", early), "SAR 549");
  assert.equal(pay(professionals, "SA", late), "SAR 749");
  assert.equal(pay(students, "PK", early), "PKR 1999");
  assert.equal(pay(students, "PK", late), "PKR 2499");
  assert.equal(pay(students, "US", early), "USD 39");
  assert.equal(pay(students, "SA", late), "USD 39"); // no SAR price in the spec
});

test("codes only lower the price, and only where they apply", () => {
  assert.equal(pay(students, "PK", late, code({})), "PKR 1999");
  assert.equal(quotePrice(professionals, "PK", late, code({})).discountApplied, false); // no group price
  assert.equal(pay(students, "US", late, code({})), "USD 39");
  assert.equal(pay(professionals, "PK", late, code({ type: "percent", value: 10 })), "PKR 17999");
  assert.equal(pay(professionals, "US", late, code({ type: "amount", value: 20, currency: "PKR" })), "USD 199");
  assert.equal(pay(professionals, "US", late, code({ type: "amount", value: 500, currency: "USD" })), "USD 199");
  const ten = { type: "percent", value: 10 } as const;
  assert.equal(pay(students, "PK", late, code({ ...ten, programSlug: "professionals" })), "PKR 2499");
  assert.equal(pay(students, "PK", late, code({ ...ten, isActive: false })), "PKR 2499");
  assert.equal(pay(students, "PK", late, code({ ...ten, expiresAt: late.toISOString() })), "PKR 2499");
});

test("course pages show regular fees, plus early bird until the last day", () => {
  const before = programFees(professionals, early);
  assert.deepEqual(before.fees.map((f) => `${f.currency} ${f.amount}`), ["PKR 19999", "SAR 749", "USD 199"]);
  assert.deepEqual(before.earlyBird?.fees.map((f) => f.amount), [14999, 549, 149]);
  assert.equal(before.earlyBird?.until, "2026-12-15");
  assert.equal(programFees(professionals, late).earlyBird, undefined);
  // The students program has no catalog page, so Pricing and the FAQ list it separately.
  assert.deepEqual(programsWithoutCourse(defaultPrograms).map((p) => p.slug), ["students"]);
});

test("program seed in the migration matches data/programs.ts", () => {
  const seed = sql("20261123000100_enrollment_settings");
  for (const p of Object.values(defaultPrograms)) {
    assert.ok(seed.includes(`('${p.slug}', 1, true, '${p.name}', '${p.startDate}', ${p.scholarshipLimit},`), p.slug);
    assert.ok(seed.includes(`'${JSON.stringify(p.prices)}',\n   '${p.earlyBirdEndsAt}')`), `${p.slug} prices`);
  }
  const d = defaultEnrollmentSettings;
  assert.match(seed, new RegExp(`'payment_reminder_hours',\\s+'${d.paymentReminderHours}'`));
  assert.match(seed, new RegExp(`'payment_expiry_hours',\\s+'${d.paymentExpiryHours}'`));
  assert.match(seed, new RegExp(`'review_alert_hours',\\s+'${d.reviewAlertHours}'`));
});

test("status lifecycle matches the migration", () => {
  const migration = sql("20261123000300_enrollment_applications");
  for (const from of applicationStatuses) {
    const match = migration.match(new RegExp(`when '${from}'\\s+then array\\[(.*?)\\]`));
    const inSql = match ? match[1].split(", ").map((s) => s.slice(1, -1)) : [];
    assert.deepEqual(inSql, [...allowedNextStatuses[from]], from);
  }
  const held = [...migration.match(/select p_status in \(([^)]*)\)/)![1].matchAll(/\w+/g)].map((m) => m[0]);
  assert.deepEqual(held, [...seatHoldingStatuses]);
  assert.ok(!canTransition("submitted", "confirmed"));
});

test("bad settings and rows fall back instead of breaking", (t) => {
  t.mock.method(console, "error", () => {});
  const settings = parseEnrollmentSettings([
    { key: "payment_expiry_hours", value: 48 },
    { key: "payment_reminder_hours", value: "soon" },
    { key: "student_email_suffixes", value: ["edu"] },
  ]);
  assert.deepEqual(settings, { ...defaultEnrollmentSettings, paymentExpiryHours: 48 });
  assert.equal(parseProgramRow({ slug: "students", prices: {} }), null);
});
