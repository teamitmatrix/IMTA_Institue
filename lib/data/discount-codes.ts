import "server-only";
import type { DiscountCode, Program } from "@/types/enrollment";
import { createAdminClient } from "@/lib/supabase/admin";
import { seatHoldingStatuses } from "@/lib/enrollment/status";

/**
 * A code that can be used for this program right now, or null. Expiry and
 * currency are checked by quotePrice(); create_application() checks again
 * under a lock, so two people can't take the last use.
 */
export async function readDiscountCode(code: string, program: Program): Promise<DiscountCode | null> {
  if (!program.id || !/^[A-Z0-9-]{3,32}$/.test(code)) return null;
  const admin = createAdminClient();
  const { data, error } = await admin.from("discount_codes").select("*").eq("code", code).maybeSingle();
  if (error) throw new Error(`discount code read failed: ${error.message}`);
  if (!data || (data.program_id && data.program_id !== program.id)) return null;

  if (data.max_uses !== null) {
    const { count, error: countError } = await admin
      .from("applications")
      .select("id", { count: "exact", head: true })
      .eq("discount_code", code)
      .in("status", [...seatHoldingStatuses, "waitlisted"]);
    if (countError) throw new Error(`discount code count failed: ${countError.message}`);
    if ((count ?? 0) >= data.max_uses) return null;
  }

  return {
    code: data.code,
    kind: data.kind,
    programSlug: data.program_id ? program.slug : null,
    type: data.type,
    value: data.value === null ? null : Number(data.value),
    currency: data.currency,
    expiresAt: data.expires_at,
    isActive: data.is_active,
  };
}
