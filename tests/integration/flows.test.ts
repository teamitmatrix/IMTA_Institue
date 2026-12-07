import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import sharp from "sharp";
import { startBackend } from "./support/backend.mjs";

/**
 * Acceptance tests (Build Spec: "Build plan and acceptance tests") against the
 * real server code and a real Postgres. No service outside this process is used.
 */
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Backend = {
  state: { calls: Row[]; receipt: Row | null; emailFails: boolean; files: Map<string, Buffer>; checkouts: Map<string, Row> };
  sql: (query: string, params?: unknown[]) => Promise<Row[]>;
  close: () => Promise<void>;
};

let backend: Backend;
let sql: Backend["sql"];
const modules = {} as {
  review: typeof import("@/lib/admin/review");
  queries: typeof import("@/lib/admin/queries");
  proofs: typeof import("@/lib/payments/proofs");
  images: typeof import("@/lib/payments/images");
  stripe: typeof import("@/lib/payments/stripe");
  webhook: typeof import("@/app/api/webhooks/stripe/route");
  whatsapp: typeof import("@/app/api/webhooks/whatsapp/route");
  cron: typeof import("@/app/api/cron/hourly/route");
  proxy: typeof import("@/proxy");
  welcome: typeof import("@/lib/data/welcome-page");
  payPage: typeof import("@/lib/data/payment-page");
  student: typeof import("@/lib/notifications/student");
};

before(async () => {
  backend = await startBackend();
  sql = backend.sql;
  modules.review = await import("@/lib/admin/review");
  modules.queries = await import("@/lib/admin/queries");
  modules.proofs = await import("@/lib/payments/proofs");
  modules.images = await import("@/lib/payments/images");
  modules.stripe = await import("@/lib/payments/stripe");
  modules.webhook = await import("@/app/api/webhooks/stripe/route");
  modules.whatsapp = await import("@/app/api/webhooks/whatsapp/route");
  modules.cron = await import("@/app/api/cron/hourly/route");
  modules.proxy = await import("@/proxy");
  modules.welcome = await import("@/lib/data/welcome-page");
  modules.payPage = await import("@/lib/data/payment-page");
  modules.student = await import("@/lib/notifications/student");
});
after(() => backend.close());

beforeEach(async () => {
  for (const table of ["applications", "stripe_events", "rate_limit_events", "payment_accounts", "sessions"]) await sql(`delete from ${table}`);
  await sql("update programs set seat_limit = null, scholarship_limit = case slug when 'students' then 10 else 0 end, end_date = null");
  await sql(`insert into payment_accounts(method, account_title, account_number, receiver_names, receiver_last4) values ('jazzcash', 'IMTA Networks', '0300 0001234', '{IMTA Networks}', '{1234}')`);
  const set = (key: string, value: unknown) => sql("update site_settings set value = $2 where key = $1", [key, JSON.stringify(value)]);
  await set("notification_email", "admin@imta.test");
  await set("admin_alert_numbers", ["+923001110000"]);
  await set("whatsapp_enabled", true);
  backend.state.calls.length = 0;
  backend.state.files.clear();
  backend.state.receipt = null;
  backend.state.emailFails = false;
});

let counter = 0;
async function apply(options: Row = {}): Promise<Row> {
  counter++;
  const student = options.program === "students";
  const payload = {
    full_name: `Person ${counter}`,
    email: `person${counter}@example.com`,
    whatsapp_e164: `+9230000${String(10000 + counter)}`,
    country_code: "PK",
    profile_type: student ? null : "other",
    university: student ? "NED" : null,
    student_proof_type: student ? "email" : null,
    payment_method: "jazzcash",
    price_amount: student ? 1999 : 14999,
    price_currency: "PKR",
    consent_terms: true,
    ...options,
  };
  const [{ id: programId }] = await sql("select id from programs where slug = $1 and is_current", [options.program ?? "professionals"]);
  const [created] = await sql("select * from create_application($1)", [JSON.stringify({ ...payload, program_id: programId })]);
  return { ...created, id: created.application_id };
}
const international = (o: Row = {}) => apply({ country_code: "US", payment_method: "stripe", price_amount: 149, price_currency: "USD", ...o });
const scholarship = () => apply({ program: "students", is_scholarship: true, scholarship_reference: "NED office", payment_method: "none", price_amount: 0 });
const read = async (id: string) => (await sql("select * from applications where id = $1", [id]))[0];
const status = async (id: string) => (await read(id)).status;
const messages = (id: string, template: string) => sql("select * from messages where application_id = $1 and template = $2", [id, template]);
const age = (id: string, hours: number) => sql(`update applications set submitted_at = now() - interval '${hours} hours' where id = $1`, [id]);
const today = new Date(Date.now() + 5 * 3_600_000).toISOString().slice(0, 10);
const goodReceipt = { app: "JazzCash", amount: 14999, currency: "PKR", transaction_id: "T-100", date: today, sender_name: "A", receiver_name: "IMTA Networks", receiver_account_last4: "1234", looks_edited: false, confidence: 0.95 };

const picture = (text: string) =>
  sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="360" height="640"><rect width="360" height="640" fill="#fff"/><rect width="360" height="90" fill="#c8102e"/><text x="20" y="300" font-size="40" font-family="Arial">${text}</text></svg>`))
    .png()
    .toBuffer();

/** What submitProofs() does after its checks: store, record, move, review. */
async function pay(app: Row, image: Buffer, receipt: Row | null) {
  backend.state.receipt = receipt;
  const path = `${app.id}/${crypto.randomUUID()}.png`;
  backend.state.files.set(`payment-proofs/${path}`, image);
  await sql("insert into payment_proofs(application_id, file_path, file_hash) values ($1, $2, $3)", [app.id, path, await modules.images.perceptualHash(image, "png")]);
  await sql("select transition_application($1, $2, 'payment_submitted', 'system')", [app.id, await status(app.id)]);
  await modules.proofs.processProofs(app.id);
  return (await sql("select * from payment_proofs where application_id = $1 order by uploaded_at desc", [app.id]))[0];
}

const signed = (event: Row, secret = "whsec_test") => {
  const body = JSON.stringify(event);
  const time = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", secret).update(`${time}.${body}`).digest("hex");
  return modules.webhook.POST(new Request("http://localhost/api/webhooks/stripe", { method: "POST", body, headers: { "stripe-signature": `t=${time},v1=${signature}` } }));
};
let eventCounter = 0;
const paidEvent = (app: Row, overrides: Row = {}) => ({
  id: `evt_${++eventCounter}`,
  object: "event",
  type: "checkout.session.completed",
  data: { object: { id: "cs_x", object: "checkout.session", payment_status: "paid", metadata: { application_id: app.id }, payment_intent: `pi_${app.id.slice(0, 8)}`, currency: "usd", amount_total: 14900, ...overrides } },
});
const refundEvent = (app: Row, refunded: boolean) => ({
  id: `evt_${++eventCounter}`,
  object: "event",
  type: "charge.refunded",
  data: { object: { id: "ch", object: "charge", payment_intent: `pi_${app.id.slice(0, 8)}`, refunded } },
});
const hourly = (secret = "cron-test") => modules.cron.GET(new Request("http://localhost/api/cron/hourly", { headers: { authorization: `Bearer ${secret}` } }));

describe("Pakistan payment", () => {
  test("clean receipt → needs_review, no flags, looks good → approve → confirmed with a welcome link", async () => {
    const app = await apply();
    const proof = await pay(app, await picture("AAA 111"), goodReceipt);
    assert.equal(await status(app.id), "needs_review");
    assert.deepEqual(proof.flags, []);
    assert.equal(proof.extracted.transaction_id, "T100");

    const [item] = await modules.queries.readQueue();
    assert.equal(item.application.id, app.id);
    assert.equal(item.latestProof?.looksGood, true);

    assert.deepEqual(await modules.review.approve(app.id, "c@imta.io"), { ok: true });
    const row = await read(app.id);
    assert.equal(row.status, "confirmed");
    const sent = await messages(app.id, "enrolment_confirmed");
    assert.deepEqual(sent.map((m) => [m.channel, m.status]).sort(), [["email", "sent"], ["whatsapp", "sent"]]);
    assert.ok(sent[0].body.includes(`/welcome/${row.welcome_token}`));
    assert.ok(!sent[0].body.includes(row.token), "the pay token is not the welcome token");

    const log = await sql("select to_status, actor from status_log where application_id = $1 order by id", [app.id]);
    assert.deepEqual(log.map((l) => l.to_status), ["submitted", "payment_submitted", "needs_review", "confirmed"]);
    assert.equal(log.at(-1)?.actor, "c@imta.io");
  });

  test("a second click on Approve changes nothing and sends nothing", async () => {
    const app = await apply();
    await pay(app, await picture("AAB 112"), goodReceipt);
    const results = await Promise.all([modules.review.approve(app.id, "a@imta.io"), modules.review.approve(app.id, "b@imta.io")]);
    assert.equal(results.filter((r) => r.ok).length, 1);
    assert.equal((await messages(app.id, "enrolment_confirmed")).length, 2); // one per channel
  });

  test("lower amount, wrong receiver, old date and low confidence are flagged", async () => {
    const app = await apply();
    const proof = await pay(app, await picture("BBB 222"), { ...goodReceipt, amount: 9000, receiver_name: "X", receiver_account_last4: "0000", date: "2025-01-01", confidence: 0.5 });
    assert.deepEqual([...proof.flags].sort(), ["AMOUNT_LOW", "DATE_MISMATCH", "UNREADABLE", "WRONG_RECEIVER"]);
  });

  test("the same screenshot on another application → DUPLICATE_IMAGE and DUPLICATE_TXN, shown as high risk", async () => {
    const image = await picture("CCC 333");
    await pay(await apply(), image, goodReceipt);
    const proof = await pay(await apply(), await sharp(image).jpeg({ quality: 60 }).toBuffer(), goodReceipt);
    assert.deepEqual([...proof.flags].sort(), ["DUPLICATE_IMAGE", "DUPLICATE_TXN"]);
  });

  test("an unreadable receipt still reaches a person", async () => {
    const app = await apply();
    const proof = await pay(app, await picture("DDD 444"), null);
    assert.deepEqual(proof.flags, ["UNREADABLE"]);
    assert.equal(await status(app.id), "needs_review");
  });

  test("only the picture goes to the AI provider", async () => {
    const app = await apply();
    await pay(app, await picture("EEE 555"), goodReceipt);
    const request = JSON.stringify(backend.state.calls.find((c) => c.ai)?.ai);
    for (const secret of [app.public_ref, "Person", "example.com", "+92300"]) assert.ok(!request.includes(secret), secret);
    assert.match(request, /"json_schema"/);
  });

  test("request info needs a reason, sends it with the upload link, and a re-upload returns to the queue", async () => {
    const app = await apply();
    await pay(app, await picture("FFF 666"), goodReceipt);
    assert.equal((await modules.review.requestInfo(app.id, "c@imta.io", "  ")).ok, false);
    assert.equal(await status(app.id), "needs_review");

    assert.equal((await modules.review.requestInfo(app.id, "c@imta.io", "The transaction ID is cut off.")).ok, true);
    assert.equal(await status(app.id), "info_requested");
    const [message] = await messages(app.id, "info_needed");
    assert.ok(message.body.includes("The transaction ID is cut off") && message.body.includes(`/pay/${app.token}`));

    await pay(app, await picture("FFF 667"), goodReceipt);
    assert.equal(await status(app.id), "needs_review");
  });

  test("reject needs a reason and sends it", async () => {
    const app = await apply();
    await pay(app, await picture("GGG 777"), goodReceipt);
    assert.equal((await modules.review.reject(app.id, "c@imta.io", "")).ok, false);
    assert.equal((await modules.review.reject(app.id, "c@imta.io", "We could not find this payment")).ok, true);
    assert.equal(await status(app.id), "rejected");
    const [message] = await messages(app.id, "application_rejected");
    assert.ok(message.body.includes("We could not find this payment"));
    assert.equal((await modules.review.approve(app.id, "c@imta.io")).ok, false, "a rejection is final");
  });

  test("nothing can be approved before it is reviewed", async () => {
    const app = await apply();
    assert.equal((await modules.review.approve(app.id, "c@imta.io")).ok, false);
    assert.equal(await status(app.id), "submitted");
    assert.equal((await modules.review.approve("not-an-id", "c@imta.io")).ok, false);
  });
});

describe("student ID asked for again", () => {
  test("only the ID is replaced, nothing goes to the AI, and the application returns to the queue", async () => {
    const studentId = await import("@/lib/enrollment/student-id");
    const pending = () => `pending/${crypto.randomUUID()}.png`;
    const png = await picture("ID");
    const [old, fresh, fake] = [pending(), pending(), pending()];
    for (const path of [old, fresh]) backend.state.files.set(`student-ids/${path}`, png);
    backend.state.files.set(`student-ids/${fake}`, Buffer.from("<html>"));

    const app = await apply({ program: "students", student_proof_type: "id_upload", student_id_path: old });
    assert.equal((await modules.payPage.readPaymentPage(app.token))?.canResendStudentId, false);
    assert.equal(await studentId.replaceStudentId(app.id, fresh), false, "not before staff ask");
    await pay(app, await picture("NNN 111"), { ...goodReceipt, amount: 1999 });
    await modules.review.requestInfo(app.id, "c@imta.io", "The student ID is not readable");
    assert.equal((await modules.payPage.readPaymentPage(app.token))?.canResendStudentId, true);

    assert.equal(await studentId.checkStudentId(fresh), null);
    assert.ok(await studentId.checkStudentId(fake), "fake file refused");
    assert.ok(await studentId.checkStudentId(old), "a file that belongs to an application can't be claimed");
    const aiCalls = () => backend.state.calls.filter((c) => c.ai).length;
    const before = aiCalls();
    assert.equal(await studentId.replaceStudentId(app.id, fresh), true);
    await sql("select transition_application($1, 'info_requested', 'payment_submitted', 'system')", [app.id]);
    await modules.proofs.processProofs(app.id);
    assert.equal(await status(app.id), "needs_review");
    assert.equal(aiCalls(), before);
    assert.ok(!backend.state.files.has(`student-ids/${old}`));
    assert.equal((await read(app.id)).student_id_path, fresh);
  });
});

describe("scholarships", () => {
  test("a request tells the student and the admin, without personal details for the admin", async () => {
    const app = await scholarship();
    await modules.student.notifyStudent(app.id, "scholarship_received");
    await modules.student.notifyAdmin(app.id, "admin_scholarship_request");
    assert.equal((await messages(app.id, "scholarship_received")).length, 2);
    const alerts = await messages(app.id, "admin_scholarship_request");
    assert.equal(alerts.length, 2);
    assert.doesNotMatch(alerts[0].body, /Person|example\.com|NED office/);
  });

  test("10 are approved, the 11th is blocked, and the confirmation never mentions it", async () => {
    const apps = [];
    for (let i = 0; i < 11; i++) apps.push(await scholarship());
    for (const app of apps.slice(0, 10)) assert.equal((await modules.review.approve(app.id, "c@imta.io")).ok, true);
    const last = await modules.review.approve(apps[10].id, "c@imta.io");
    assert.deepEqual(last, { ok: false, message: "All scholarship seats are used." });
    assert.equal(await status(apps[10].id), "scholarship_review");
    assert.equal((await messages(apps[10].id, "enrolment_confirmed")).length, 0);
    for (const message of await messages(apps[0].id, "enrolment_confirmed")) assert.doesNotMatch(message.body, /scholar|orphan|free/i);

    const counters = await modules.queries.readCounters();
    assert.equal(counters.programs.find((p) => p.scholarshipLimit === 10)?.scholarships, 10);
  });

  test("a rejected request offers the live group price", async () => {
    const app = await scholarship();
    await modules.review.reject(app.id, "c@imta.io", "The reference could not confirm it");
    const [message] = await messages(app.id, "application_rejected");
    assert.ok(message.body.includes("PKR 1,999"), message.body);
  });

  test("a scholarship has no payment page", async () => {
    const app = await scholarship();
    assert.equal(await modules.payPage.readPaymentPage(app.token), null);
  });
});

describe("Stripe", () => {
  test("checkout uses the saved price and the application id; an open session is reused", async () => {
    const app = await international();
    const first = await modules.stripe.startCheckout(app.id);
    const second = await modules.stripe.startCheckout(app.id);
    assert.equal(first.kind, "redirect");
    assert.deepEqual(first, second);
    const created = backend.state.calls.filter((c) => c.stripe === "POST /v1/checkout/sessions");
    assert.equal(created.length, 1);
    assert.equal(created[0].form["line_items[0][price_data][unit_amount]"], "14900");
    assert.equal(created[0].form["line_items[0][price_data][currency]"], "usd");
    assert.equal(created[0].form["metadata[application_id]"], app.id);
  });

  test("unsigned and wrongly signed webhooks are refused", async () => {
    const app = await international();
    const unsigned = await modules.webhook.POST(new Request("http://localhost/api/webhooks/stripe", { method: "POST", body: "{}" }));
    assert.equal(unsigned.status, 400);
    assert.equal((await signed(paidEvent(app), "wrong")).status, 400);
    assert.equal(await status(app.id), "submitted");
  });

  test("the same event twice, at once and later, sends one confirmation", async () => {
    const app = await international();
    const event = paidEvent(app);
    await Promise.all([signed(event), signed(event)]);
    await signed(event);
    await signed(paidEvent(app));
    assert.equal(await status(app.id), "confirmed");
    assert.equal((await messages(app.id, "enrolment_confirmed")).length, 2);
    assert.equal(backend.state.calls.filter((c) => c.email?.text?.includes("is confirmed!")).length, 1);
    assert.equal(backend.state.calls.filter((c) => c.whatsapp?.template.name === "enrolment_confirmed").length, 1);
  });

  test("a wrong amount is not confirmed and alerts the admin; unpaid is ignored", async () => {
    const app = await international();
    await signed(paidEvent(app, { amount_total: 100 }));
    assert.equal(await status(app.id), "submitted");
    assert.equal((await messages(app.id, "admin_payment_problem")).length, 2);
    await signed(paidEvent(app, { payment_status: "unpaid" }));
    assert.equal(await status(app.id), "submitted");
  });

  test("partial refund keeps the seat; full refund ends it and closes the welcome page; a late paid event can't reopen it", async () => {
    const app = await international();
    await signed(paidEvent(app));
    const { welcome_token: token } = await read(app.id);
    assert.ok(await modules.welcome.readWelcomePage(token));
    await signed(refundEvent(app, false));
    assert.equal(await status(app.id), "confirmed");
    await signed(refundEvent(app, true));
    assert.equal(await status(app.id), "refunded");
    assert.equal(await modules.welcome.readWelcomePage(token), null);
    await signed(paidEvent(app));
    assert.equal(await status(app.id), "refunded");
  });

  test("a refund that can't change the status alerts the admin", async () => {
    const app = await international();
    await sql("update applications set stripe_payment_intent_id = $2 where id = $1", [app.id, `pi_${app.id.slice(0, 8)}`]);
    await signed(refundEvent(app, true));
    assert.equal(await status(app.id), "submitted");
    assert.equal((await messages(app.id, "admin_payment_problem")).length, 2);
  });

  test("paying twice alerts the admin", async () => {
    const app = await international();
    await signed(paidEvent(app));
    await signed(paidEvent(app, { payment_intent: "pi_second" }));
    assert.equal((await messages(app.id, "admin_payment_problem")).length, 2);
  });
});

describe("reminders, expiry and waitlist", () => {
  test("the job needs its secret", async () => {
    assert.equal((await hourly("wrong")).status, 401);
  });

  test("one reminder after 24 hours, expiry and a free seat after 72", async () => {
    const early = await apply();
    const due = await apply();
    const card = await international();
    const old = await apply();
    await age(early.id, 5);
    await age(due.id, 25);
    await age(card.id, 25);
    await age(old.id, 73);
    const [{ n: before }] = await sql("select seats_taken(program_id) n from applications where id = $1", [old.id]);

    assert.equal((await hourly()).status, 200);
    await hourly();
    assert.equal((await messages(due.id, "payment_reminder")).length, 2);
    assert.match((await messages(card.id, "payment_reminder_card"))[0].body, /card payment/);
    assert.equal((await messages(early.id, "payment_reminder")).length, 0);
    assert.equal(await status(old.id), "expired");
    assert.equal((await messages(old.id, "payment_reminder")).length, 0);
    const [{ n: afterwards }] = await sql("select seats_taken(program_id) n from applications where id = $1", [old.id]);
    assert.equal(afterwards, before - 1);
  });

  test("24-hour hold: two reminders, then expiry, then the unpaid application is deleted a week later", async () => {
    const set = (key: string, value: unknown) => sql("update site_settings set value = $2 where key = $1", [key, JSON.stringify(value)]);
    await set("payment_reminder_hours", 8);
    await set("payment_expiry_hours", 24);
    try {
      const first = await apply();
      const last = await apply();
      const gone = await apply();
      const proof = await apply();
      const reopened = await apply();
      await age(first.id, 9);
      await age(last.id, 9);
      await hourly();
      await age(last.id, 21);
      await hourly();
      await hourly();
      assert.equal((await messages(first.id, "payment_reminder")).length, 2, "first reminder only (email + WhatsApp)");
      const both = await messages(last.id, "payment_reminder");
      assert.equal(both.length, 4, "two reminders, each once");
      assert.ok(both.some((m) => /ends in 4 hours/.test(m.body)));

      await age(gone.id, 25);
      await age(proof.id, 25);
      await age(reopened.id, 25);
      await hourly();
      for (const app of [gone, proof, reopened]) assert.equal(await status(app.id), "expired");
      await sql("insert into payment_proofs(application_id, file_path) values ($1, 'x.jpg')", [proof.id]);
      await sql("update applications set status_changed_at = now() - interval '8 days' where id = any($1)", [[gone.id, proof.id, reopened.id]]);
      await sql("update applications set status = 'submitted', status_changed_at = now(), submitted_at = now() where id = $1", [reopened.id]);
      await hourly();
      assert.equal((await sql("select id from applications where id = $1", [gone.id])).length, 0, "unpaid and expired a week: deleted");
      assert.equal(await status(proof.id), "expired", "an uploaded payment is never deleted");
      assert.equal(await status(reopened.id), "submitted", "reopened by staff: kept");
    } finally {
      await set("payment_reminder_hours", 24);
      await set("payment_expiry_hours", 72);
    }
  });

  test("a card payment in progress is closed before the seat is released; a finished one is not expired", async () => {
    const app = await international();
    await modules.stripe.startCheckout(app.id);
    const session = backend.state.checkouts.get((await read(app.id)).stripe_checkout_session_id)!;
    await age(app.id, 73);
    session.status = "complete";
    await hourly();
    assert.equal(await status(app.id), "submitted");
    session.status = "open";
    await hourly();
    assert.equal(session.status, "expired");
    assert.equal(await status(app.id), "expired");
    await signed(paidEvent(app));
    assert.equal(await status(app.id), "confirmed", "a payment that arrives late takes the seat back");
  });

  test("12 hours in review alerts the admin once", async () => {
    const app = await apply();
    await pay(app, await picture("HHH 888"), goodReceipt);
    await sql("update applications set status_changed_at = now() - interval '13 hours' where id = $1", [app.id]);
    await hourly();
    await hourly();
    assert.equal((await messages(app.id, "admin_review_waiting")).length, 2); // email + one number
  });

  test("full program → waitlist; a cancelled seat can be offered; never oversold", async () => {
    await sql("update programs set seat_limit = 1 where slug = 'professionals'");
    const first = await apply();
    const second = await apply();
    assert.equal(first.status, "submitted");
    assert.equal(second.status, "waitlisted");
    assert.deepEqual(await modules.review.offerSeat(second.id, "c@imta.io"), { ok: false, message: "The program is full." });

    await pay(first, await picture("III 999"), goodReceipt);
    await modules.review.approve(first.id, "c@imta.io");
    assert.equal((await modules.review.cancel(first.id, "c@imta.io", "Student withdrew", "cancelled")).ok, true);
    assert.equal((await modules.review.offerSeat(second.id, "c@imta.io")).ok, true);
    assert.equal(await status(second.id), "submitted");
    assert.equal((await messages(second.id, "application_received_pk")).length, 2);
  });

  test("files are deleted 6 months after the cohort ends; the fields that were read stay", async () => {
    const app = await apply();
    await pay(app, await picture("JJJ 123"), goodReceipt);
    await hourly();
    assert.equal(backend.state.files.size, 1);
    await sql("update programs set start_date = '2025-01-01', end_date = '2025-02-01' where slug = 'professionals'");
    await hourly();
    await sql("update programs set start_date = '2027-01-11', end_date = null where slug = 'professionals'");
    assert.equal(backend.state.files.size, 0);
    const [proof] = await sql("select * from payment_proofs where application_id = $1", [app.id]);
    assert.equal(proof.file_path, null);
    assert.equal(proof.extracted.transaction_id, "T100");
  });
});

describe("messages", () => {
  test("a failed email does not stop WhatsApp, and the hourly job sends it later", async () => {
    backend.state.emailFails = true;
    const app = await international();
    await signed(paidEvent(app));
    const channel = async (name: string) => (await messages(app.id, "enrolment_confirmed")).find((m) => m.channel === name)!;
    assert.equal((await channel("email")).status, "failed");
    assert.equal((await channel("whatsapp")).status, "sent");
    backend.state.emailFails = false;
    await hourly();
    assert.equal((await channel("email")).status, "sent");
  });

  test("until WhatsApp is approved: email sends, WhatsApp waits, and a person can send it by hand", async () => {
    await sql("update site_settings set value = 'false' where key = 'whatsapp_enabled'");
    const app = await international();
    await signed(paidEvent(app));
    const sent = await messages(app.id, "enrolment_confirmed");
    const whatsapp = sent.find((m) => m.channel === "whatsapp")!;
    assert.equal(sent.find((m) => m.channel === "email")?.status, "sent");
    assert.equal(whatsapp.status, "queued");
    assert.equal(whatsapp.attempts, 0);

    assert.equal((await modules.review.markSentByHand(whatsapp.id, "c@imta.io")).ok, true);
    assert.equal((await modules.review.markSentByHand(whatsapp.id, "c@imta.io")).ok, false);
    await sql("update site_settings set value = 'true' where key = 'whatsapp_enabled'");
    await hourly();
    assert.equal(backend.state.calls.filter((c) => c.whatsapp?.template.name === "enrolment_confirmed").length, 0, "not sent again");
  });

  test("messages older than 24 hours are never sent late", async () => {
    await sql("update site_settings set value = 'false' where key = 'whatsapp_enabled'");
    const app = await international();
    await signed(paidEvent(app));
    await sql("update messages set created_at = now() - interval '25 hours' where application_id = $1", [app.id]);
    await sql("update site_settings set value = 'true' where key = 'whatsapp_enabled'");
    await hourly();
    assert.equal((await messages(app.id, "enrolment_confirmed")).find((m) => m.channel === "whatsapp")?.status, "queued");
  });

  test("class reminder: confirmed students only, once per session", async () => {
    const confirmed = await international();
    await signed(paidEvent(confirmed));
    const waiting = await apply();
    await sql("insert into sessions(program_id, type, number, title, starts_at) select program_id, 'class', 1, 'How modern AI works', now() + interval '60 minutes' from applications where id = $1", [confirmed.id]);
    await hourly();
    await hourly();
    const sent = await messages(confirmed.id, "class_reminder");
    assert.equal(sent.length, 2);
    assert.match(sent[0].body, /session 1, "How modern AI works"/);
    assert.equal((await messages(waiting.id, "class_reminder")).length, 0);
  });

  test("WhatsApp delivery results: signed requests only", async () => {
    const app = await international();
    await signed(paidEvent(app));
    const message = (await messages(app.id, "enrolment_confirmed")).find((m) => m.channel === "whatsapp")!;
    const body = JSON.stringify({ entry: [{ changes: [{ value: { statuses: [{ id: message.provider_id, status: "delivered" }] } }] }] });
    const send = (signature: string) => modules.whatsapp.POST(new Request("http://localhost/x", { method: "POST", body, headers: { "x-hub-signature-256": signature } }));
    assert.equal((await send("sha256=bad")).status, 401);
    assert.equal((await send(`sha256=${createHmac("sha256", "app-secret").update(body).digest("hex")}`)).status, 200);
    assert.equal((await messages(app.id, "enrolment_confirmed")).find((m) => m.channel === "whatsapp")?.status, "delivered");
    const verify = (token: string) => modules.whatsapp.GET(new Request(`http://localhost/x?hub.mode=subscribe&hub.verify_token=${token}&hub.challenge=42`));
    assert.equal((await verify("wrong")).status, 403);
    assert.equal(await (await verify("verify-me")).text(), "42");
  });
});

describe("links and private files", () => {
  const visit = async (path: string, cookie?: string) => {
    const { NextRequest } = await import("next/server");
    return modules.proxy.proxy(new NextRequest(`http://localhost:3000${path}`, cookie ? { headers: { cookie } } : undefined));
  };

  test("wrong tokens are a 404; pay and welcome tokens are not interchangeable", async () => {
    const app = await international();
    await signed(paidEvent(app));
    const row = await read(app.id);
    const codes: [string, number][] = [
      [`/pay/${row.token}`, 200],
      [`/welcome/${row.welcome_token}`, 200],
      [`/welcome/${row.welcome_token}/calendar.ics`, 200],
      [`/pay/${"0".repeat(64)}`, 404],
      ["/pay/abc", 404],
      [`/pay/${row.public_ref}`, 404],
      [`/pay/${row.welcome_token}`, 404],
      [`/welcome/${row.token}`, 404],
      [`/welcome/${row.welcome_token}/other`, 404],
    ];
    for (const [path, code] of codes) assert.equal((await visit(path)).status, code, path);
  });

  test("the payment page holds no personal details", async () => {
    const app = await apply();
    const page = JSON.stringify(await modules.payPage.readPaymentPage(app.token));
    const row = await read(app.id);
    for (const secret of [row.full_name, row.email, row.whatsapp_e164, row.welcome_token, row.id]) assert.ok(!page.includes(secret));
  });

  test("admin pages redirect to the login without a live session", async () => {
    for (const cookie of [undefined, "imta-admin-seen=1", "sb-x-auth-token=abc"]) {
      const response = await visit("/admin/applications", cookie);
      assert.equal(response.status, 303);
      assert.ok(response.headers.get("location")?.endsWith("/admin/login"));
    }
  });

  test("buckets are private, signed links last 10 minutes, and a plain URL is refused", async () => {
    const app = await apply();
    await pay(app, await picture("KKK 321"), goodReceipt);
    assert.deepEqual(await sql("select id from storage.buckets where public"), []);
    await modules.queries.readQueue();
    assert.equal(backend.state.calls.find((c) => c.signed)?.expiresIn, 600);
    const [file] = backend.state.files.keys();
    for (const path of [`object/${file}`, `object/public/${file}`]) {
      assert.notEqual((await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/${path}`)).status, 200);
    }
  });

  test("the student page shows links, checklist and schedule", async () => {
    const app = await international();
    await signed(paidEvent(app));
    await sql(`update site_settings set value = '{"professionals":{"zoom":"https://zoom.test/1","community":"javascript:alert(1)"}}' where key = 'program_links'`);
    await sql("insert into sessions(program_id, type, number, title, starts_at) select program_id, 'orientation', 1, 'Welcome', '2027-01-04T15:00:00Z' from applications where id = $1", [app.id]);
    const page = await modules.welcome.readWelcomePage((await read(app.id)).welcome_token);
    assert.equal(page?.zoom, "https://zoom.test/1");
    assert.equal(page?.community, null, "only https links");
    assert.equal(page?.sessions[0].title, "Welcome");
    assert.ok((page?.checklist.length ?? 0) > 0);
  });
});

describe("admin data", () => {
  test("search by name, email, phone, reference and transaction ID; filters combine", async () => {
    const app = await apply({ full_name: "Zainab Unique", utm_campaign: "launch" });
    await apply();
    await pay(app, await picture("LLL 654"), { ...goodReceipt, transaction_id: "TX 777-888" });
    const row = await read(app.id);
    for (const search of ["zainab", row.email, row.whatsapp_e164, row.public_ref, "tx777888"]) {
      const { rows, total } = await modules.queries.listApplications({ search }, 1);
      assert.deepEqual([rows.map((r) => r.id), total], [[app.id], 1], search);
    }
    assert.equal((await modules.queries.listApplications({ status: "needs_review", campaign: "launch" }, 1)).total, 1);
    assert.equal((await modules.queries.listApplications({ region: "INTL" }, 1)).total, 0);
    // A search can't smuggle in its own filter.
    assert.equal((await modules.queries.listApplications({ search: 'x",status.eq.needs_review,full_name.ilike."%' }, 1)).total, 0);
  });

  test("counters match the database", async () => {
    const paid = await international();
    await signed(paidEvent(paid));
    const local = await apply();
    await pay(local, await picture("MMM 987"), goodReceipt);
    const counters = await modules.queries.readCounters();
    assert.deepEqual(counters.revenue, [{ currency: "USD", amount: 149 }]);
    assert.equal(counters.pending, 1);
    const waiting = await scholarship();
    await sql("update applications set status_changed_at = now() - interval '3 hours' where id = $1", [waiting.id]);
    assert.deepEqual((await modules.queries.readQueue()).map((q) => q.application.id), [waiting.id, local.id], "oldest first");
    assert.equal(counters.programs.find((p) => p.name === "AI for Professionals")?.confirmed, 1);
  });

  test("name edits and cohort moves are logged; a cohort must exist", async () => {
    const app = await international();
    await signed(paidEvent(app));
    assert.equal((await modules.review.editName(app.id, "a@imta.io", "New   Name")).ok, true);
    assert.equal((await read(app.id)).full_name, "New Name");
    assert.equal((await modules.review.moveToNextCohort(app.id, "a@imta.io")).ok, false);
    await sql("insert into programs(slug, cohort, name, start_date, prices) select slug, 2, name, '2027-06-01', prices from programs where slug = 'professionals' and cohort = 1");
    assert.equal((await modules.review.moveToNextCohort(app.id, "a@imta.io")).ok, true);
    const log = await sql("select action from staff_log where application_id = $1 order by id", [app.id]);
    assert.deepEqual(log.map((l) => l.action), ["Changed the name", "Moved to the next cohort"]);
    await sql("delete from applications where id = $1", [app.id]);
    await sql("delete from programs where cohort = 2");
  });

  test("a price changed in Settings is used for new applications; earlier ones keep theirs", async () => {
    const { readProgram } = await import("@/lib/data/programs");
    const { quotePrice } = await import("@/lib/enrollment/pricing");
    const app = await apply();
    await sql(`update programs set prices = jsonb_set(prices, '{PK,early}', '12345') where slug = 'professionals'`);
    const program = await readProgram("professionals");
    assert.equal(quotePrice(program!, "PK", new Date("2026-12-01T00:00:00Z")).amount, 12345);
    assert.equal(Number((await read(app.id)).price_amount), 14999);
    await sql(`update programs set prices = jsonb_set(prices, '{PK,early}', '14999') where slug = 'professionals'`);
  });
});
