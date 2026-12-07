"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CreditCard, LoaderCircle, Upload } from "lucide-react";
import { createStudentIdUpload } from "@/lib/actions/enrollment";
import { createProofUploads, payByCard, submitProofs, submitStudentId } from "@/lib/actions/payment";
import { STUDENT_ID_MAX_BYTES, studentIdTypes } from "@/lib/validations/enrollment";
import { MAX_PROOF_BYTES, MAX_PROOF_FILES, proofExtension, proofMimeTypes, type ProofExtension } from "@/lib/validations/proof";
import { Button } from "@/components/ui/button";
import { ServerError } from "@/components/forms/form-parts";

const connectionError = "We couldn't reach the server. Please check your connection and try again.";

/** Payment screenshot upload. Files go straight to private storage, then the server checks them. */
export function ProofUpload({ token }: { token: string }) {
  const router = useRouter();
  const id = useId();
  const [files, setFiles] = useState<{ file: File; extension: ProofExtension }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const choose = (list: FileList | null) => {
    setError(null);
    setFiles([]);
    const chosen = [...(list ?? [])];
    if (chosen.length === 0) return;
    if (chosen.length > MAX_PROOF_FILES) return setError(`Please choose up to ${MAX_PROOF_FILES} files.`);
    const checked = chosen.map((file) => ({ file, extension: proofExtension(file.name) }));
    const usable = checked.filter(
      (c): c is { file: File; extension: ProofExtension } => c.extension !== null && c.file.size > 0 && c.file.size <= MAX_PROOF_BYTES,
    );
    if (usable.length < checked.length) return setError("Please choose JPG, PNG, HEIC or PDF files, 8 MB each or smaller.");
    setFiles(usable);
  };

  const send = () => {
    if (files.length === 0) return setError("Please choose your payment screenshot first.");
    setError(null);
    startTransition(async () => {
      try {
        const slots = await createProofUploads({ token, files: files.map(({ file, extension }) => ({ extension, size: file.size })) });
        if (!slots.ok) return setError(slots.message);

        const { createClient } = await import("@/lib/supabase/client");
        const bucket = createClient().storage.from("payment-proofs");
        for (const [i, slot] of slots.data.entries()) {
          const { file, extension } = files[i];
          const { error: uploadError } = await bucket.uploadToSignedUrl(slot.path, slot.token, file, {
            contentType: proofMimeTypes[extension],
          });
          if (uploadError) return setError("The upload didn't finish. Please try again.");
        }

        const result = await submitProofs({ token, paths: slots.data.map((slot) => slot.path) });
        if (!result.ok) return setError(result.message);
        router.refresh();
      } catch {
        setError(connectionError);
      }
    });
  };

  return (
    <section aria-labelledby={`${id}-title`} className="mt-8 rounded-2xl border border-line bg-surface-muted p-6">
      <h2 id={`${id}-title`} className="text-xl font-semibold text-ink">
        Upload your payment screenshot
      </h2>
      <p id={`${id}-hint`} className="mt-1 text-sm text-ink-muted">
        JPG, PNG, HEIC or PDF, up to 3 files of 8 MB. The amount, date and transaction ID must be visible.
      </p>
      <div className="mt-4 space-y-4">
        {error ? <ServerError id={`${id}-error`} message={error} /> : null}
        <input
          type="file"
          multiple
          accept=".jpg,.jpeg,.png,.heic,.heif,.pdf"
          aria-labelledby={`${id}-title`}
          aria-describedby={`${id}-hint`}
          disabled={isPending}
          onChange={(event) => choose(event.target.files)}
          className="block w-full rounded-control border border-line-strong bg-surface p-2 text-sm text-ink-muted file:mr-3 file:rounded-md file:border-0 file:bg-brand-soft file:px-3 file:py-2 file:text-sm file:font-semibold file:text-brand-ink"
        />
        <Button size="lg" fullWidth onClick={send} disabled={isPending} aria-busy={isPending || undefined}>
          {isPending ? <LoaderCircle aria-hidden className="size-4 animate-spin" /> : <Upload aria-hidden className="size-4" />}
          {isPending ? "Uploading…" : "Send payment proof"}
        </Button>
      </div>
    </section>
  );
}

/** Shown when staff asked for a clearer student ID. Kept apart from payment proofs, which an AI reads. */
export function StudentIdUpload({ token }: { token: string }) {
  const router = useRouter();
  const id = useId();
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const choose = (chosen: File | null) => {
    const usable = chosen !== null && chosen.type in studentIdTypes && chosen.size > 0 && chosen.size <= STUDENT_ID_MAX_BYTES;
    setFile(usable ? chosen : null);
    setError(chosen && !usable ? "Please choose a JPG, PNG or PDF up to 5 MB." : null);
  };

  const send = () => {
    if (!file) return setError("Please choose your student ID first.");
    startTransition(async () => {
      try {
        const slot = await createStudentIdUpload({ type: file.type, size: file.size });
        if (!slot.ok) return setError(slot.message);
        const { createClient } = await import("@/lib/supabase/client");
        const { error: uploadError } = await createClient()
          .storage.from("student-ids")
          .uploadToSignedUrl(slot.data.path, slot.data.token, file, { contentType: file.type });
        if (uploadError) return setError("The upload didn't finish. Please try again.");
        const result = await submitStudentId({ token, path: slot.data.path });
        if (!result.ok) return setError(result.message);
        router.refresh();
      } catch {
        setError(connectionError);
      }
    });
  };

  return (
    <section aria-labelledby={`${id}-title`} className="mt-8 rounded-2xl border border-line bg-surface-muted p-6">
      <h2 id={`${id}-title`} className="text-xl font-semibold text-ink">
        Upload your student ID
      </h2>
      <p id={`${id}-hint`} className="mt-1 text-sm text-ink-muted">
        Only if we asked for it. JPG, PNG or PDF, up to 5 MB. Only our admissions staff can see it.
      </p>
      <div className="mt-4 space-y-4">
        {error ? <ServerError id={`${id}-error`} message={error} /> : null}
        <input
          type="file"
          accept=".jpg,.jpeg,.png,.pdf"
          aria-labelledby={`${id}-title`}
          aria-describedby={`${id}-hint`}
          disabled={isPending}
          onChange={(event) => choose(event.target.files?.[0] ?? null)}
          className="block w-full rounded-control border border-line-strong bg-surface p-2 text-sm text-ink-muted file:mr-3 file:rounded-md file:border-0 file:bg-brand-soft file:px-3 file:py-2 file:text-sm file:font-semibold file:text-brand-ink"
        />
        <Button size="lg" variant="outline" fullWidth onClick={send} disabled={isPending} aria-busy={isPending || undefined}>
          {isPending ? "Uploading…" : "Send student ID"}
        </Button>
      </div>
    </section>
  );
}

export function CardPaymentButton({ token, label }: { token: string; label: string }) {
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const pay = () => {
    setError(null);
    startTransition(async () => {
      const result = await payByCard(token).catch(() => null);
      if (result?.ok) window.location.assign(result.data.url);
      else setError(result?.message ?? connectionError);
    });
  };

  return (
    <div className="mt-8 space-y-4">
      {error ? <ServerError id={`${id}-error`} message={error} /> : null}
      <Button size="lg" fullWidth onClick={pay} disabled={isPending} aria-busy={isPending || undefined}>
        {isPending ? <LoaderCircle aria-hidden className="size-4 animate-spin" /> : <CreditCard aria-hidden className="size-4" />}
        {label}
      </Button>
      <p className="text-center text-xs text-ink-subtle">Secure card payment by Stripe. Already paid? Your confirmation can take a minute; refresh this page.</p>
    </div>
  );
}
