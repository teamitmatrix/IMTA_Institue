import "server-only";
import { defaultEnrollmentSettings, type EnrollmentSettings } from "@/data/programs";
import { isSupabaseAdminConfigured } from "@/lib/env/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseEnrollmentSettings } from "@/lib/enrollment/parse";

const keys = ["payment_reminder_hours", "payment_expiry_hours", "review_alert_hours", "student_email_suffixes"];

/** Timing windows and eligibility rules from `site_settings` (private rows). */
export async function readEnrollmentSettings(): Promise<EnrollmentSettings> {
  if (!isSupabaseAdminConfigured()) return defaultEnrollmentSettings;
  try {
    const { data, error } = await createAdminClient().from("site_settings").select("key, value").in("key", keys);
    if (error) {
      console.error("[settings] read failed, using defaults:", error.message);
      return defaultEnrollmentSettings;
    }
    return parseEnrollmentSettings(data ?? []);
  } catch (error) {
    console.error("[settings] unexpected error, using defaults:", error instanceof Error ? error.message : error);
    return defaultEnrollmentSettings;
  }
}
