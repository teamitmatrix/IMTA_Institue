import "server-only";
import { sniffFileType, STUDENT_ID_PATH } from "@/lib/enrollment/eligibility";
import { createAdminClient } from "@/lib/supabase/admin";
import { STUDENT_ID_MAX_BYTES } from "@/lib/validations/enrollment";

export const STUDENT_ID_BUCKET = "student-ids";

/** Downloads the pending upload and checks it by content. Returns a message when it isn't usable. */
export async function checkStudentId(path: string | undefined): Promise<string | null> {
  const invalid = "Please upload your student ID as a JPG, PNG or PDF up to 5 MB.";
  const match = path?.match(STUDENT_ID_PATH);
  if (!path || !match) return invalid;

  const admin = createAdminClient();
  // A file that belongs to an application can't be claimed (or deleted) by another one.
  const { data: owner, error: ownerError } = await admin.from("applications").select("id").eq("student_id_path", path).limit(1);
  if (ownerError) throw new Error(`student ID could not be checked: ${ownerError.message}`);
  if (owner.length > 0) return invalid;

  const bucket = admin.storage.from(STUDENT_ID_BUCKET);
  const { data: file, error } = await bucket.download(path);
  if (error || !file) return invalid;
  const type = sniffFileType(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
  if (file.size <= STUDENT_ID_MAX_BYTES && type === match[1]) return null;

  await bucket.remove([path]);
  return invalid;
}

/** Replaces a student ID the staff asked for again. False = the application isn't waiting for one. */
export async function replaceStudentId(applicationId: string, path: string): Promise<boolean> {
  const admin = createAdminClient();
  const { data: before, error } = await admin.from("applications").select("student_id_path").eq("id", applicationId).single();
  if (error) throw new Error(`application could not be read: ${error.message}`);
  const { data: saved, error: saveError } = await admin
    .from("applications")
    .update({ student_id_path: path })
    .eq("id", applicationId)
    .eq("status", "info_requested")
    .eq("student_proof_type", "id_upload")
    .select("id");
  if (saveError) throw new Error(`student ID could not be saved: ${saveError.message}`);
  if (saved.length === 0) return false;
  if (before.student_id_path) await admin.storage.from(STUDENT_ID_BUCKET).remove([before.student_id_path]);
  return true;
}
