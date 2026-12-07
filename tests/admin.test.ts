import { test } from "node:test";
import assert from "node:assert/strict";
import { csvCell, toCsv } from "@/lib/admin/csv";
import { canTake, pickTeacher, summarize, type TeacherLoad } from "@/lib/admin/dashboard-summary";
import { accountForm, codeForm, endOfPakistanDay, generalForm, linksForm, programForm, sessionForm } from "@/lib/admin/settings-schema";
import { whatsappLink } from "@/lib/admin/whatsapp-link";
import { lastDayInPakistan } from "@/lib/enrollment/display";
import { templates } from "@/lib/notifications/templates";
import { buildCalendar } from "@/lib/utils/ics";
import { formatPakistanDateTime, formatWait } from "@/lib/utils/pakistan-time";

const program = {
  name: "AI for Professionals",
  start_date: "2027-01-11",
  end_date: "",
  schedule_text: "",
  seat_limit: "",
  scholarship_limit: "0",
  is_open: "on",
  early_until: "2026-12-15",
  pk_regular: "19999",
  pk_early: "14999",
  pk_group: "",
  usd_regular: "199",
  usd_early: "149",
  sar_regular: "749",
  sar_early: "549",
};

test("program settings produce the stored shape; the last early-bird day is included", () => {
  const saved = programForm.parse(program);
  assert.deepEqual(saved.prices, { PK: { regular: 19999, early: 14999 }, INTL: { USD: { regular: 199, early: 149 }, SAR: { regular: 749, early: 549 } } });
  assert.equal(saved.early_bird_ends_at, new Date("2026-12-16T00:00:00+05:00").toISOString());
  assert.equal(lastDayInPakistan(endOfPakistanDay("2026-12-15")), "2026-12-15");
  assert.equal(saved.seat_limit, null);
  assert.equal(saved.is_open, true);
  assert.equal(programForm.parse({ ...program, is_open: undefined }).is_open, false);
  assert.equal("SAR" in programForm.parse({ ...program, sar_regular: "", sar_early: "" }).prices.INTL, false);
});

test("settings that would break pricing are refused", () => {
  for (const bad of [{ pk_regular: "0" }, { pk_regular: "" }, { pk_early: "20000" }, { usd_regular: "abc" }, { sar_regular: "" }, { start_date: "soon" }, { end_date: "2026-01-01" }, { seat_limit: "0" }, { seat_limit: "1.5" }]) {
    assert.equal(programForm.safeParse({ ...program, ...bad }).success, false, JSON.stringify(bad));
  }
});

test("accounts, links, codes, sessions and general settings are validated", () => {
  const account = { method: "jazzcash", account_title: "IMTA", account_number: "03001234567", bank_name: "", instructions: "", receiver_names: "IMTA Networks, IMTA", receiver_last4: "4567", is_active: "on" };
  assert.deepEqual(accountForm.parse(account).receiver_names, ["IMTA Networks", "IMTA"]);
  assert.equal(accountForm.safeParse({ ...account, receiver_last4: "45" }).success, false);

  const links = { professionals_zoom: "https://zoom.us/j/1", professionals_community: "", students_zoom: "", students_community: "", setup_checklist: "One\n\n Two " };
  assert.deepEqual(linksForm.parse(links).setup_checklist, ["One", "Two"]);
  for (const url of ["javascript:alert(1)", "http://zoom.us", "zoom"]) assert.equal(linksForm.safeParse({ ...links, professionals_zoom: url }).success, false, url);

  const code = { code: "grp-1", kind: "group", program_id: "", type: "group_price", value: "", currency: "", max_uses: "", expires_on: "" };
  assert.equal(codeForm.parse(code).code, "GRP-1");
  assert.equal(codeForm.safeParse({ ...code, type: "percent", value: "100" }).success, false);
  assert.equal(codeForm.safeParse({ ...code, type: "amount", value: "500" }).success, false);

  const session = { program_id: "123e4567-e89b-42d3-a456-426614174000", type: "class", number: "1", title: "Intro", starts: "2027-01-11T20:00", duration_minutes: "120" };
  assert.equal(sessionForm.parse(session).starts_at, "2027-01-11T15:00:00.000Z");

  const general = { payment_reminder_hours: "24", payment_expiry_hours: "72", review_alert_hours: "12", student_email_suffixes: ".edu.pk, .edu", notification_email: "", team_inquiry_email: "a@imta.io", admin_alert_numbers: "+923001234567" };
  assert.deepEqual(generalForm.parse(general).student_email_suffixes, [".edu.pk", ".edu"]);
  assert.equal(generalForm.parse(general).whatsapp_enabled, false);
  for (const bad of [{ payment_reminder_hours: "72" }, { student_email_suffixes: "edu" }, { admin_alert_numbers: "0300" }]) assert.equal(generalForm.safeParse({ ...general, ...bad }).success, false);
});

test("CSV cells can't become formulas and stay intact", () => {
  assert.equal(csvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)");
  assert.equal(csvCell("+923001234567"), "'+923001234567");
  assert.equal(csvCell('a "b", c'), '"a ""b"", c"');
  assert.equal(csvCell(null), "");
  assert.equal(csvCell(14999), "14999");
  assert.equal(toCsv(["A"], [["x"]]), "﻿A\r\nx\r\n");
});

test("calendar file is valid: UTC times, escaping, folding", () => {
  const ics = buildCalendar("AI, for; Pros", [{ id: "1", title: `Session 1, ${"long ".repeat(30)}`, startsAt: "2027-01-11T15:00:00Z", durationMinutes: 120, url: "https://zoom.us/j/1" }], new Date("2026-12-01T00:00:00Z"));
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /END:VCALENDAR\r\n$/);
  assert.match(ics, /DTSTART:20270111T150000Z\r\nDTEND:20270111T170000Z/);
  assert.match(ics, /X-WR-CALNAME:AI\\, for\\; Pros/);
  for (const line of ics.split("\r\n")) assert.ok(Buffer.byteLength(line) <= 75, line);
});

test("WhatsApp fallback link, Pakistan times and every template Meta needs", () => {
  assert.equal(whatsappLink("+923001234567", "Hi & bye"), "https://wa.me/923001234567?text=Hi%20%26%20bye");
  assert.equal(formatPakistanDateTime("2027-01-11T15:00:00Z"), "Mon, 11 Jan 2027, 8:00 pm PKT");
  assert.equal(formatWait("2026-12-01T00:00:00Z", new Date("2026-12-02T03:20:00Z")), "1 d 3 h");
  for (const name of ["application_received_pk", "payment_received", "enrolment_confirmed", "info_needed", "application_rejected", "payment_reminder", "scholarship_received", "class_reminder", "admin_new_payment"]) {
    assert.ok(name in templates, name);
  }
});

// ── Dashboard and teachers ──────────────────────────────────────────────────

test("dashboard: fees received vs pending, per program", () => {
  const programs = [
    { id: "p1", name: "Professionals", cohort: 1, is_current: true, seat_limit: 30 },
    { id: "p2", name: "Students", cohort: 1, is_current: true, seat_limit: null },
    { id: "old", name: "Students", cohort: 0, is_current: false, seat_limit: null },
  ];
  const app = (id: string, program_id: string, status: Parameters<typeof summarize>[0][number]["status"], price_amount: number | string, price_currency = "PKR", is_scholarship = false) => ({ id, program_id, status, price_amount, price_currency, is_scholarship });
  const s = summarize(
    [
      app("1", "p1", "confirmed", "14999.00"),
      app("2", "p1", "paid", 39, "USD"),
      app("3", "p1", "submitted", 14999),
      app("4", "p1", "needs_review", 14999),
      app("5", "p2", "confirmed", 0, "PKR", true),
      app("6", "p2", "refunded", 1999),
      app("7", "p2", "waitlisted", 1999),
    ],
    programs,
  );
  assert.deepEqual(s.received, [{ currency: "PKR", amount: 14999 }, { currency: "USD", amount: 39 }]);
  assert.deepEqual(s.pending, [{ currency: "PKR", amount: 29998 }]);
  assert.equal(s.counts.enrolled, 2);
  assert.equal(s.counts.closed, 1);
  assert.deepEqual(s.programs.map((p) => p.id), ["p1", "p2"], "an old cohort without applications is hidden");
  assert.equal(s.programs[0].counts.inReview, 1);
  assert.deepEqual(s.programs[1].received, [], "scholarships and refunds are not money received");
});

test("teachers: only active, available, teaching and not full; most free room first", () => {
  const t = (id: string, o: Partial<TeacherLoad> = {}): TeacherLoad => ({ id, full_name: id, is_active: true, is_available: true, max_students: 10, programIds: ["p1"], students: 0, ...o });
  assert.ok(!canTake(t("a", { is_active: false }), "p1"));
  assert.ok(!canTake(t("a", { is_available: false }), "p1"));
  assert.ok(!canTake(t("a", { programIds: ["p2"] }), "p1"));
  assert.ok(!canTake(t("a", { students: 10 }), "p1"));
  assert.ok(canTake(t("a", { max_students: null, students: 500 }), "p1"));
  assert.equal(pickTeacher([t("busy", { students: 8 }), t("free", { students: 2, max_students: 4 }), t("big", { students: 3, max_students: 30 })], "p1")?.id, "big");
  assert.equal(pickTeacher([t("b", { students: 1 }), t("a", { students: 1 })], "p1")?.id, "a");
  assert.equal(pickTeacher([t("full", { students: 10 })], "p1"), null);
});
