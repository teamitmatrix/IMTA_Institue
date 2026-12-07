"use server";

import { randomUUID } from "node:crypto";
import { after } from "next/server";
import * as z from "zod/mini";
import type { Database } from "@/types/database";
import type { ActionResult } from "@/lib/utils/action-result";
import { contactFallback, runSafely } from "@/lib/actions/shared";
import { PAY_TOKEN } from "@/lib/data/payment-page";
import { isSupabaseAdminConfigured } from "@/lib/env/server";
import { heicToJpg, perceptualHash, PROOF_MAX_BYTES, sniffProof } from "@/lib/payments/images";
import { checkStudentId, replaceStudentId } from "@/lib/enrollment/student-id";
import { PROOF_BUCKET, processProofs, processProofsSafely } from "@/lib/payments/proofs";
import { startCheckout } from "@/lib/payments/stripe";
import { ProgramFullError, transition } from "@/lib/payments/status";
import { rateLimit } from "@/lib/security/rate-limit";
import { getRequestMeta } from "@/lib/security/request";
import { createAdminClient } from "@/lib/supabase/admin";
import { MAX_PROOF_FILES, proofExtensions } from "@/lib/validations/proof";

type Application = Database["public"]["Tables"]["applications"]["Row"];

const invalidLink = "This link isn't valid any more. Please use the link we sent you.";
const full = `The program is full, so we can't take this payment. ${contactFallback}`;
const MAX_PROOFS_PER_APPLICATION = 12;

const uploadSchema = z.object({
  token: z.string().check(z.regex(PAY_TOKEN)),
  files: z
    .array(z.object({ extension: z.enum(proofExtensions), size: z.number().check(z.positive(), z.maximum(PROOF_MAX_BYTES)) }))
    .check(z.minLength(1), z.maxLength(MAX_PROOF_FILES)),
});

const submitSchema = z.object({
  token: z.string().check(z.regex(PAY_TOKEN)),
  paths: z.array(z.string().check(z.maxLength(120))).check(z.minLength(1), z.maxLength(MAX_PROOF_FILES)),
});

/** An application that is still waiting for this kind of payment. */
async function findPayable(token: string, kind: "proof" | "card"): Promise<Application | null> {
  const { data, error } = await createAdminClient().from("applications").select("*").eq("token", token).maybeSingle();
  if (error) throw new Error(`application could not be read: ${error.message}`);
  if (!data || data.is_scholarship) return null;
  const isCard = data.payment_method === "stripe";
  if (isCard !== (kind === "card")) return null;
  const open = kind === "card" ? ["submitted", "expired"] : ["submitted", "info_requested", "expired"];
  return open.includes(data.status) ? data : null;
}

async function limited(bucket: string, limit: number): Promise<boolean> {
  const { ipHash } = await getRequestMeta();
  return !(await rateLimit(`${bucket}:ip:${ipHash.slice(0, 40)}`, limit, 3600));
}

const tooMany = { ok: false, message: "Too many attempts. Please wait a while and try again." } as const;

/** One-time links for uploading payment proofs straight to the private bucket. */
export async function createProofUploads(input: unknown): Promise<ActionResult<{ path: string; token: string }[]>> {
  return runSafely("proof-upload", async () => {
    const parsed = uploadSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: "Please choose up to 3 JPG, PNG, HEIC or PDF files, 8 MB each." };
    if (!isSupabaseAdminConfigured()) return { ok: false, message: `We couldn't take your upload. ${contactFallback}` };
    if (await limited("proof", 15)) return tooMany;
    const app = await findPayable(parsed.data.token, "proof");
    if (!app) return { ok: false, message: invalidLink };

    const bucket = createAdminClient().storage.from(PROOF_BUCKET);
    const uploads = [];
    for (const { extension } of parsed.data.files) {
      const path = `${app.id}/${randomUUID()}.${extension === "jpeg" ? "jpg" : extension}`;
      const { data, error } = await bucket.createSignedUploadUrl(path);
      if (error) throw new Error(`signed upload failed: ${error.message}`);
      uploads.push({ path, token: data.token });
    }
    return { ok: true, data: uploads };
  });
}

/** Checks the uploaded files, records them and starts the review. */
export async function submitProofs(input: unknown): Promise<ActionResult> {
  return runSafely("proof", async () => {
    const parsed = submitSchema.safeParse(input);
    if (!parsed.success || !isSupabaseAdminConfigured()) return { ok: false, message: invalidLink };
    if (await limited("proof", 15)) return tooMany;
    const app = await findPayable(parsed.data.token, "proof");
    if (!app) return { ok: false, message: invalidLink };

    const admin = createAdminClient();
    const bucket = admin.storage.from(PROOF_BUCKET);
    const own = new RegExp(`^${app.id}/[0-9a-f-]{36}\\.(jpg|png|heic|pdf)$`);
    const paths = [...new Set(parsed.data.paths)];
    if (!paths.every((path) => own.test(path))) return { ok: false, message: invalidLink };

    const { data: earlier, error: earlierError } = await admin.from("payment_proofs").select("file_path").eq("application_id", app.id);
    if (earlierError) throw new Error(earlierError.message);
    if (earlier.some((row) => row.file_path && paths.includes(row.file_path))) return { ok: false, message: "These files were already sent." };
    if (earlier.length + paths.length > MAX_PROOFS_PER_APPLICATION) {
      return { ok: false, message: `You've reached the upload limit. ${contactFallback}` };
    }

    // Validate and convert everything before anything is recorded.
    const rows: { application_id: string; file_path: string; file_hash: string }[] = [];
    for (const path of paths) {
      const stored = await prepareFile(app.id, path);
      if (!stored) {
        await bucket.remove([...paths, ...rows.map((row) => row.file_path)]);
        return { ok: false, message: "One of the files isn't a readable JPG, PNG, HEIC or PDF up to 8 MB. Please try again." };
      }
      rows.push({ application_id: app.id, ...stored });
    }

    const { data: saved, error: saveError } = await admin.from("payment_proofs").insert(rows).select("id");
    if (saveError) throw new Error(`proofs could not be saved: ${saveError.message}`);
    const undo = async () => {
      await admin.from("payment_proofs").delete().in("id", saved.map((row) => row.id));
      await bucket.remove(rows.map((row) => row.file_path));
    };

    try {
      const from = app.status === "expired" ? "submitted" : app.status;
      // Coming back after the hold ended: take a seat again if there is one.
      if (app.status === "expired" && !(await transition(app.id, "expired", "submitted", "system", "Student returned with a payment"))) {
        await undo();
        return { ok: false, message: invalidLink };
      }
      if (!(await transition(app.id, from, "payment_submitted"))) {
        await undo();
        return { ok: false, message: "Your payment proof was already received." };
      }
    } catch (error) {
      await undo();
      if (error instanceof ProgramFullError) return { ok: false, message: full };
      throw error;
    }

    after(() => processProofsSafely(app.id, saved[0].id));
    return { ok: true, data: undefined };
  });
}

const studentIdSchema = z.object({
  token: z.string().check(z.regex(PAY_TOKEN)),
  path: z.string().check(z.maxLength(120)),
});

/** A new student ID, when staff asked for one. It never goes to the AI check. */
export async function submitStudentId(input: unknown): Promise<ActionResult> {
  return runSafely("student-id", async () => {
    const parsed = studentIdSchema.safeParse(input);
    if (!parsed.success || !isSupabaseAdminConfigured()) return { ok: false, message: invalidLink };
    if (await limited("student-id-again", 10)) return tooMany;
    const app = await findPayable(parsed.data.token, "proof");
    if (app?.status !== "info_requested" || app.student_proof_type !== "id_upload") return { ok: false, message: invalidLink };
    const problem = await checkStudentId(parsed.data.path);
    if (problem) return { ok: false, message: problem };
    if (!(await replaceStudentId(app.id, parsed.data.path))) return { ok: false, message: invalidLink };
    if (await transition(app.id, "info_requested", "payment_submitted", "system", "New student ID")) await processProofs(app.id);
    return { ok: true, data: undefined };
  });
}

/** Checks a file by content and converts HEIC. null = not usable. */
async function prepareFile(applicationId: string, path: string): Promise<{ file_path: string; file_hash: string } | null> {
  const bucket = createAdminClient().storage.from(PROOF_BUCKET);
  const { data: file, error } = await bucket.download(path);
  if (error || !file || file.size > PROOF_MAX_BYTES) return null;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffProof(bytes);
  if (!type) return null;

  try {
    if (type !== "heic") return { file_path: path, file_hash: await perceptualHash(bytes, type) };
    const jpg = await heicToJpg(bytes);
    const jpgPath = `${applicationId}/${randomUUID()}.jpg`;
    const { error: uploadError } = await bucket.upload(jpgPath, jpg, { contentType: "image/jpeg" });
    if (uploadError) throw new Error(uploadError.message);
    await bucket.remove([path]);
    return { file_path: jpgPath, file_hash: await perceptualHash(jpg, "jpg") };
  } catch (reason) {
    console.error("[proof] file rejected:", reason instanceof Error ? reason.message : reason);
    return null;
  }
}

/** Stripe Checkout link for the payment page's card button. */
export async function payByCard(token: unknown): Promise<ActionResult<{ url: string }>> {
  return runSafely("card", async () => {
    if (typeof token !== "string" || !PAY_TOKEN.test(token) || !isSupabaseAdminConfigured()) return { ok: false, message: invalidLink };
    if (await limited("card", 20)) return tooMany;
    const app = await findPayable(token, "card");
    if (!app) return { ok: false, message: invalidLink };
    if (app.status === "expired") {
      try {
        await transition(app.id, "expired", "submitted", "system", "Student returned to pay");
      } catch (error) {
        if (error instanceof ProgramFullError) return { ok: false, message: full };
        throw error;
      }
    }
    const checkout = await startCheckout(app.id);
    if (checkout.kind === "redirect") return { ok: true, data: { url: checkout.url } };
    if (checkout.kind === "paid") return { ok: false, message: "Your payment went through. Your seat is being confirmed; please refresh in a moment." };
    return { ok: false, message: `Card payment isn't available right now. ${contactFallback}` };
  });
}
