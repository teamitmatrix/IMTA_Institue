import "server-only";
import type { ApplicationStatus } from "@/types/enrollment";
import { createAdminClient } from "@/lib/supabase/admin";

/** Thrown when the program (or scholarship) has no seat left. */
export class ProgramFullError extends Error {}

/**
 * Changes a status through the database's rules and audit log. False means the
 * application was no longer in `from`: someone else got there first.
 */
export async function transition(
  applicationId: string,
  from: ApplicationStatus,
  to: ApplicationStatus,
  actor = "system",
  reason?: string,
): Promise<boolean> {
  const { data, error } = await createAdminClient().rpc("transition_application", {
    p_application_id: applicationId,
    p_from: from,
    p_to: to,
    p_actor: actor,
    p_reason: reason ?? null,
  });
  if (error?.code === "IM002" || error?.code === "IM003") throw new ProgramFullError(error.message);
  if (error) throw new Error(`status change ${from} → ${to} failed: ${error.code} ${error.message}`);
  return data === true;
}
