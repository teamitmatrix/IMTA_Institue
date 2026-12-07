import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyAdmin, notifyStudent } from "@/lib/notifications/student";
import { runChecks, type Extraction } from "@/lib/payments/checks";
import { extractReceipt } from "@/lib/payments/extract";
import { forVision, sameImage, sniffProof } from "@/lib/payments/images";
import { transition } from "@/lib/payments/status";

export const PROOF_BUCKET = "payment-proofs";
/** Staff view files through links that die after 10 minutes. */
const VIEW_SECONDS = 600;

/** Short-lived link for the admin dashboard. Never send it in a message. */
export async function createProofViewUrl(path: string): Promise<string | null> {
  const { data, error } = await createAdminClient().storage.from(PROOF_BUCKET).createSignedUrl(path, VIEW_SECONDS);
  return error ? null : data.signedUrl;
}

/**
 * Reads and checks every new proof of an application, then moves it to
 * needs_review. A failed AI check never blocks: the proof is flagged
 * UNREADABLE and a person reviews it. Safe to run again.
 */
export async function processProofs(applicationId: string): Promise<void> {
  const admin = createAdminClient();
  const { data: app, error } = await admin
    .from("applications")
    .select("id, status, price_amount, created_at, submitted_at")
    .eq("id", applicationId)
    .single();
  if (error) throw new Error(`application could not be read: ${error.message}`);
  if (app.status !== "payment_submitted") return;

  const [{ data: proofs, error: proofError }, { data: accounts, error: accountError }] = await Promise.all([
    admin.from("payment_proofs").select("*").eq("application_id", applicationId).is("processed_at", null).order("uploaded_at"),
    admin.from("payment_accounts").select("receiver_names, receiver_last4").eq("is_active", true),
  ]);
  if (proofError || accountError) throw new Error(`proofs could not be read: ${(proofError ?? accountError)?.message}`);

  const receivers = {
    names: accounts.flatMap((a) => a.receiver_names),
    last4: accounts.flatMap((a) => a.receiver_last4),
  };
  const allFlags = new Set<string>();

  for (const proof of proofs) {
    const extraction = proof.file_path ? await readProof(proof.file_path) : null;
    // Saved before the duplicate check, so two uploads at the same moment still see each other.
    if (extraction) {
      const { error: saveError } = await admin.from("payment_proofs").update({ extracted: extraction }).eq("id", proof.id);
      if (saveError) throw new Error(`extraction could not be saved: ${saveError.message}`);
    }
    const flags = runChecks({
      extraction,
      expectedAmount: Number(app.price_amount),
      createdAt: app.created_at,
      submittedAt: app.submitted_at,
      receivers,
      duplicateTransaction: await isDuplicateTransaction(applicationId, extraction),
      duplicateImage: await isDuplicateImage(applicationId, proof.file_hash),
    });
    flags.forEach((flag) => allFlags.add(flag));
    const { error: flagError } = await admin
      .from("payment_proofs")
      .update({ flags, processed_at: new Date().toISOString() })
      .eq("id", proof.id);
    if (flagError) throw new Error(`flags could not be saved: ${flagError.message}`);
  }

  if (await transition(applicationId, "payment_submitted", "needs_review")) {
    await notifyAdmin(applicationId, "admin_new_payment", {
      once: proofs.at(-1)?.id ?? `checked-again:${new Date().toISOString()}`,
      extra: { flags: allFlags.size > 0 ? [...allFlags].join(", ") : "none" },
    });
  }
}

/** For after(): a failure is logged, and the hourly job tries again. */
export async function processProofsSafely(applicationId: string, batch: string): Promise<void> {
  try {
    await Promise.all([notifyStudent(applicationId, "payment_received", { once: batch }), processProofs(applicationId)]);
  } catch (error) {
    console.error("[proofs] processing failed:", error instanceof Error ? error.message : error);
  }
}

async function readProof(path: string): Promise<Extraction | null> {
  try {
    const { data, error } = await createAdminClient().storage.from(PROOF_BUCKET).download(path);
    if (error || !data) return null;
    const bytes = new Uint8Array(await data.arrayBuffer());
    const type = sniffProof(bytes);
    if (type === "pdf") return await extractReceipt({ bytes, type });
    return await extractReceipt({ bytes: await forVision(bytes), type: "jpg" });
  } catch (error) {
    console.error("[proofs] file could not be read:", error instanceof Error ? error.message : error);
    return null;
  }
}

async function isDuplicateTransaction(applicationId: string, extraction: Extraction | null): Promise<boolean> {
  if (!extraction?.transaction_id) return false;
  const { data, error } = await createAdminClient()
    .from("payment_proofs")
    .select("id")
    .eq("extracted->>transaction_id", extraction.transaction_id)
    .neq("application_id", applicationId)
    .limit(1);
  if (error) throw new Error(`transaction check failed: ${error.message}`);
  return data.length > 0;
}

async function isDuplicateImage(applicationId: string, hash: string | null): Promise<boolean> {
  if (!hash) return false;
  const admin = createAdminClient();
  const page = 1000;
  for (let from = 0; ; from += page) {
    const { data, error } = await admin
      .from("payment_proofs")
      .select("file_hash")
      .neq("application_id", applicationId)
      .not("file_hash", "is", null)
      .order("id")
      .range(from, from + page - 1);
    if (error) throw new Error(`image check failed: ${error.message}`);
    if (data.some((row) => row.file_hash && sameImage(hash, row.file_hash))) return true;
    if (data.length < page) return false;
  }
}
