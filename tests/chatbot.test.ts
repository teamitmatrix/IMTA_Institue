import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { courses } from "@/data/courses";
import { defaultEnrollmentSettings, defaultPrograms } from "@/data/programs";
import { decodeVector, embeddingInputs, encodeVector, findMatches } from "@/lib/chatbot/embeddings";
import { answerParts, chatSchema, latestQuestion, searchQueries } from "@/lib/chatbot/messages";
import { buildKnowledge, configOfferings } from "@/lib/chatbot/knowledge";
import { heldOutQuestions } from "@/tests/chatbot-held-out";
import { chatbotQuestions } from "@/tests/chatbot-questions";

const build = (now: Date, programs = defaultPrograms) =>
  buildKnowledge({ programs, offerings: configOfferings(programs, now), settings: defaultEnrollmentSettings, now });
const early = new Date("2026-12-01T00:00:00Z");
const late = new Date("2026-12-20T00:00:00Z");
const text = (now: Date, id: string, programs = defaultPrograms) => build(now, programs).find((c) => c.id === id)!.text;

test("chunks are complete, unique and small enough", () => {
  const chunks = build(early);
  assert.equal(new Set(chunks.map((c) => c.id)).size, chunks.length);
  for (const c of chunks) {
    assert.ok(c.text.length >= 20 && c.text.length <= 1800, `${c.id}: ${c.text.length} characters`);
    assert.ok(c.questions.length >= 1, c.id);
    assert.doesNotMatch(c.text, /undefined|null|NaN|\[object|\*\*/, c.id);
    assert.doesNotMatch(c.questions.join(" "), /\*/, c.id);
  }
  for (const { slug } of courses) for (const part of ["", "-learn", "-format", "-price"]) assert.ok(chunks.some((c) => c.id === `course-${slug}${part}`));
});

test("every link opens a real page", () => {
  for (const { url, id } of build(early)) {
    const page = url.split(/[?#]/)[0];
    const ok = page.startsWith("/courses/") ? courses.some((c) => `/courses/${c.slug}` === page) : existsSync(`app${page === "/" ? "" : page}/page.tsx`);
    assert.ok(ok, `${id}: ${url}`);
  }
});

test("prices follow the live data, and a price change needs no new embeddings", () => {
  assert.match(text(early, "pricing-all"), /PKR 14,999/);
  assert.match(text(early, "pricing-all"), /Foundations for Students costs: in Pakistan PKR 1,999 \(early bird\), regular PKR 2,499; in Saudi Arabia USD 39 \(no early-bird price here\)/);
  assert.doesNotMatch(text(late, "pricing-all"), /14,999/);
  const raised = structuredClone(defaultPrograms);
  raised.professionals.prices.PK.regular = 25000;
  raised.professionals.scheduleText = "Mon, Wed, Fri 8 pm PKT";
  raised.students.isOpen = false;
  assert.match(text(late, "pricing-all", raised), /PKR 25,000/);
  assert.match(text(late, "dates-times", raised), /Mon, Wed, Fri/);
  assert.match(text(late, "apply-open", raised), /Students: applications are closed/);
  const hashes = (chunks: ReturnType<typeof build>) => embeddingInputs(chunks).map((i) => i.hash).join();
  assert.equal(hashes(build(early)), hashes(build(new Date("2027-06-01T00:00:00Z"), raised)));
  // So no fixed chunk may hold a price or a date.
  for (const c of build(early).filter((c) => !c.live)) assert.doesNotMatch(c.text, /(PKR|SAR|USD) \d|\b202[67]\b/, c.id);
});

test("a fee or date set for another course shows up", () => {
  const offerings = configOfferings(defaultPrograms, early);
  offerings["prompt-engineering"].fees = [{ currency: "PKR", amount: 9000 }];
  offerings["prompt-engineering"].cohort.startDate = "2027-02-01";
  offerings["prompt-engineering"].isScheduled = true;
  const chunks = buildKnowledge({ programs: defaultPrograms, offerings, settings: defaultEnrollmentSettings, now: early });
  const of = (id: string) => chunks.find((c) => c.id === id)!.text;
  assert.match(of("pricing-all"), /Prompt Engineering: PKR 9,000/);
  assert.match(of("dates-start"), /Prompt Engineering starts February 1, 2027/);
  assert.match(of("course-prompt-engineering-price"), /9,000/);
});

test("nothing private or undecided is in the knowledge", () => {
  const all = build(early).map((c) => c.text).join("\n");
  assert.doesNotMatch(all, /\/(admin|pay|welcome)\/|IBAN|\b03\d{9}\b|SUPABASE_|secret|TBC/i);
  assert.match(text(early, "pricing-refund"), /not been published/);
});

test("test questions point at real chunks", () => {
  const ids = new Set(build(early).map((c) => c.id));
  for (const q of [...chatbotQuestions, ...heldOutQuestions]) for (const id of q.expect) assert.ok(ids.has(id), `${q.question}: ${id}`);
});

test("vector search returns each chunk once, best first", () => {
  const v = (...n: number[]) => decodeVector(encodeVector(n));
  const store = [{ chunkId: "a", values: v(1, 0) }, { chunkId: "a", values: v(0, 1) }, { chunkId: "b", values: v(0.6, 0.8) }];
  assert.deepEqual(findMatches([0, 1], store, 5).map((m) => m.chunkId), ["a", "b"]);
  assert.equal(findMatches([0, 1], store, 5, 0.9).length, 1);
  assert.throws(() => findMatches([1], store), /sizes differ/);
});

test("saved embeddings match the knowledge", (t) => {
  const { vectors } = JSON.parse(readFileSync("chatbot/embeddings.json", "utf8"));
  if (vectors.length === 0) return t.skip("not embedded yet: npm run chatbot:embed");
  assert.deepEqual(vectors.map((v: { hash: string }) => v.hash), embeddingInputs(build(early)).map((i) => i.hash), "Run npm run chatbot:embed");
});

test("answers link only to our own pages, email and profiles", () => {
  const links = (text: string) => answerParts(text).flatMap((p) => p.href ?? []);
  assert.deepEqual(links("See **/apply?program=students**. Or [Courses](/courses/prompt-engineering#apply), institute@imta.io!"), [
    "/apply?program=students", "/courses/prompt-engineering#apply", "mailto:institute@imta.io"]);
  assert.deepEqual(links("http://evil.com https://evil.com/apply javascript:alert(1) /admin /pay/abc //evil.com https://imta.io.evil.com [x](https://evil.com/faq) and/or /applyx https://imta.io@evil.com"), []);
  assert.deepEqual(links("https://www.instagram.com/imtaaiinstitute/"), ["https://www.instagram.com/imtaaiinstitute/"]);
});

test("chat input is limited, and follow-ups search with the question before", () => {
  const user = (content: string) => ({ role: "user" as const, content });
  assert.ok(!chatSchema.safeParse({ messages: [] }).success);
  assert.ok(!chatSchema.safeParse({ messages: [{ role: "system", content: "x" }] }).success);
  assert.ok(!chatSchema.safeParse({ messages: Array(10).fill(user("x")) }).success);
  assert.ok(!chatSchema.safeParse({ messages: [user("  ")] }).success);
  assert.equal(latestQuestion([user("x".repeat(501))]), null);
  assert.equal(latestQuestion([user("a"), { role: "assistant", content: "b" }]), null);
  assert.deepEqual(searchQueries([user("Prompt Engineering?"), { role: "assistant", content: "…" }, user("fees?")]), ["fees?", "Prompt Engineering?\nfees?"]);
});
