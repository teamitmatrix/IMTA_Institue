import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { renderTemplate, templates, templateVariables, type TemplateName } from "@/lib/notifications/templates";
import { looksGood, parseExtraction, runChecks, type CheckInput, type Extraction } from "@/lib/payments/checks";
import { forVision, perceptualHash, sameImage, sniffProof } from "@/lib/payments/images";
import { proofExtension } from "@/lib/validations/proof";

const good: Extraction = {
  app: "JazzCash",
  amount: 14999,
  currency: "PKR",
  transaction_id: "T123456",
  date: "2026-12-03",
  sender_name: "A",
  receiver_name: "IMTA Networks",
  receiver_account_last4: "1234",
  looks_edited: false,
  confidence: 0.95,
};
const check = (extraction: Partial<Extraction> | null, rest: Partial<CheckInput> = {}) =>
  runChecks({
    extraction: extraction && { ...good, ...extraction },
    expectedAmount: 14999,
    createdAt: "2026-12-02T10:00:00Z",
    submittedAt: "2026-12-02T10:00:00Z",
    receivers: { names: ["IMTA NETWORKS"], last4: ["1234"] },
    duplicateTransaction: false,
    duplicateImage: false,
    ...rest,
  }).join();

test("a correct receipt has no flags and looks good", () => {
  assert.equal(check({}), "");
  assert.equal(looksGood(good, []), true);
  assert.equal(looksGood({ ...good, confidence: 0.89 }, []), false);
  assert.equal(looksGood({ ...good, looks_edited: true }, []), false);
  assert.equal(looksGood(good, ["AMOUNT_LOW"]), false);
  assert.equal(looksGood(null, []), false);
});

test("each failed check adds its flag", () => {
  assert.equal(check({ amount: 14998 }), "AMOUNT_LOW");
  assert.equal(check({ amount: 20000 }), "");
  assert.equal(check({ amount: 14999, currency: "USD" }), "AMOUNT_LOW");
  assert.equal(check({ receiver_name: "Someone", receiver_account_last4: "9999" }), "WRONG_RECEIVER");
  assert.equal(check({ receiver_name: "Someone", receiver_account_last4: "**1234" }), ""); // last 4 is enough
  assert.equal(check({ receiver_name: "imta  networks.", receiver_account_last4: null }), ""); // name is enough
  assert.equal(check({ receiver_name: "I", receiver_account_last4: null }), "WRONG_RECEIVER"); // no partial match
  assert.equal(check({}, { receivers: { names: [], last4: [] } }), "WRONG_RECEIVER");
  assert.equal(check({}, { duplicateTransaction: true, duplicateImage: true }), "DUPLICATE_TXN,DUPLICATE_IMAGE");
});

test("unreadable: low confidence, missing key fields, or no reading at all", () => {
  assert.equal(check({ confidence: 0.69 }), "UNREADABLE");
  assert.equal(check({ confidence: 0.7 }), "");
  assert.equal(check({ confidence: NaN }), "UNREADABLE");
  assert.equal(check({ amount: null }), "UNREADABLE");
  assert.equal(check({ transaction_id: " - " }), "UNREADABLE");
  assert.equal(check({ date: null }), "UNREADABLE");
  assert.equal(check({ receiver_name: " ", receiver_account_last4: null }), "UNREADABLE");
  assert.equal(check(null), "UNREADABLE");
  assert.equal(check(null, { duplicateImage: true }), "DUPLICATE_IMAGE,UNREADABLE");
});

test("date window uses Pakistan days: application day to 7 days later", () => {
  assert.equal(check({ date: "2026-12-01" }), "DATE_MISMATCH");
  assert.equal(check({ date: "2026-12-02" }), "");
  assert.equal(check({ date: "2026-12-09" }), "");
  assert.equal(check({ date: "2026-12-10" }), "DATE_MISMATCH");
  assert.equal(check({ date: "03/12/2026" }), "DATE_MISMATCH");
  // 20:00 UTC on the 1st is already the 2nd in Pakistan.
  assert.equal(check({ date: "2026-12-01" }, { createdAt: "2026-12-01T20:00:00Z" }), "DATE_MISMATCH");
  // Returned after the hold ended: the window moves, the start doesn't.
  assert.equal(check({ date: "2026-12-12" }, { submittedAt: "2026-12-08T10:00:00Z" }), "");
});

test("model output is validated and normalized, never trusted", () => {
  assert.equal(parseExtraction(JSON.stringify({ ...good, transaction_id: "t-123 456", confidence: 7 }))?.transaction_id, "T123456");
  assert.equal(parseExtraction(JSON.stringify({ ...good, confidence: 7 }))?.confidence, 1);
  assert.equal(parseExtraction("not json"), null);
  assert.equal(parseExtraction(JSON.stringify({ ...good, amount: "14999" })), null);
  assert.equal(parseExtraction(JSON.stringify({ ...good, app: "PayPal" })), null);
});

test("files are recognized by content", () => {
  const heic = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypheic0000")]);
  assert.equal(sniffProof(heic), "heic");
  assert.equal(sniffProof(Buffer.from("\x89PNG\r\n\x1a\n........", "latin1")), "png");
  assert.equal(sniffProof(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), "jpg");
  assert.equal(sniffProof(Buffer.from("%PDF-1.7")), "pdf");
  for (const fake of ["<svg>", "GIF89a", "\0\0\0\x18ftypmp42", ""]) assert.equal(sniffProof(Buffer.from(fake, "latin1")), null);
  assert.equal(proofExtension("IMG_1.HEIF"), "heic");
  assert.equal(proofExtension("a.svg"), null);
});

const receipt = (amount: string, txn: string, name: string) =>
  sharp(
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280"><rect width="720" height="1280" fill="#fff"/>
<rect width="720" height="180" fill="#c8102e"/><text x="260" y="110" font-size="48" fill="#fff" font-family="Arial">JazzCash</text>
<text x="180" y="300" font-size="40" font-family="Arial">Transaction Successful</text><text x="230" y="420" font-size="64" font-family="Arial">Rs. ${amount}</text>
<text x="60" y="560" font-size="34" font-family="Arial">TID: ${txn}</text><text x="60" y="640" font-size="34" font-family="Arial">To: IMTA Networks</text>
<text x="60" y="720" font-size="34" font-family="Arial">From: ${name}</text><text x="60" y="800" font-size="34" font-family="Arial">03 Dec 2026 04:15 PM</text>
<rect y="1180" width="720" height="100" fill="#eee"/></svg>`),
  );

test("duplicate images are found after re-saving, and similar receipts are not", async () => {
  const original = await receipt("14,999", "012345678901", "Ali Khan").png().toBuffer();
  const hash = await perceptualHash(original, "png");
  const same = async (bytes: Buffer, type: "jpg" | "png" = "jpg") => sameImage(hash, await perceptualHash(bytes, type));

  assert.equal(await same(original, "png"), true);
  assert.equal(await same(await sharp(original).jpeg({ quality: 60 }).toBuffer()), true, "recompressed");
  assert.equal(await same(await sharp(original).resize(540).jpeg({ quality: 80 }).toBuffer()), true, "resized");
  assert.equal(await same(await receipt("14,999", "998877665544", "Sara Ahmed Siddiqui").png().toBuffer(), "png"), false, "other payment, same app");
  assert.equal(await same(await receipt("1,999", "555511112222", "Bilal").jpeg().toBuffer()), false, "other amount");
  assert.equal(sameImage("sha256:a", "sha256:a"), true);
  assert.equal(sameImage("sha256:a", hash), false);

  // What the AI provider gets: a JPEG without metadata.
  const sent = await forVision(await sharp(original).withExif({ IFD0: { Artist: "Ali Khan" } }).jpeg().toBuffer());
  assert.equal((await sharp(sent).metadata()).exif, undefined);
  assert.equal(sniffProof(sent), "jpg");
});

test("templates: every variable is filled, in Meta's order", () => {
  assert.deepEqual(templateVariables("payment_reminder"), ["name", "program", "upload_link", "hours_left"]);
  const filled = renderTemplate("payment_reminder", { name: "Ali", program: "P", upload_link: "L", hours_left: "48" });
  assert.equal(filled.text, "Hi Ali, your seat in P is still held for you. Upload your payment screenshot here to confirm it: L. The hold ends in 48 hours.");
  assert.deepEqual(filled.parameters, ["Ali", "P", "L", "48"]);
  assert.throws(() => renderTemplate("payment_reminder", { name: "Ali" }), /program, upload_link, hours_left/);
  for (const name of Object.keys(templates) as TemplateName[]) {
    const { text, subject } = renderTemplate(name, Object.fromEntries(templateVariables(name).map((v) => [v, "$1{{x}}"])));
    assert.ok(!/\{\{(?!x)/.test(text + subject), name);
  }
  // Scholarship privacy: the confirmation never mentions it.
  assert.doesNotMatch(templates.enrolment_confirmed.text, /scholar|orphan/i);
});
