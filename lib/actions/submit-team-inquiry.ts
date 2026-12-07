"use server";

import { after } from "next/server";
import * as z from "zod/mini";
import { teamInquirySchema } from "@/lib/validations/team-inquiry";
import { checkSpamTraps } from "@/lib/security/spam";
import { rateLimit } from "@/lib/security/rate-limit";
import { getRequestMeta } from "@/lib/security/request";
import { isSupabaseAdminConfigured } from "@/lib/env/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyTeamInquiry } from "@/lib/notifications/team-inquiry";
import { contactFallback, hashForKey, mapDbError, readBooleanSetting, runSafely } from "@/lib/actions/shared";
import type { ActionResult } from "@/lib/utils/action-result";

/** Team-training request: stored apart from student applications, with its own inbox. */
export async function submitTeamInquiry(input: unknown): Promise<ActionResult> {
  return runSafely("inquiry", () => handle(input));
}

async function handle(input: unknown): Promise<ActionResult> {
  const parsed = teamInquirySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Please check the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }
  const data = parsed.data;

  const verdict = checkSpamTraps(data);
  if (verdict.spam) {
    if (verdict.reason === "honeypot") return { ok: true, data: undefined };
    if (verdict.reason === "too-fast") {
      return { ok: false, message: "That was quick! Please review your details and submit again." };
    }
    return { ok: false, message: "This form has expired. Please refresh the page and try again." };
  }

  const meta = await getRequestMeta();
  const [ipOk, emailOk] = await Promise.all([
    rateLimit(`inquiry:ip:${meta.ipHash.slice(0, 40)}`, 5, 3600),
    rateLimit(`inquiry:email:${hashForKey(data.workEmail)}`, 3, 3600),
  ]);
  if (!ipOk || !emailOk) return { ok: false, message: "Too many attempts. Please wait a while and try again." };

  if (!isSupabaseAdminConfigured()) {
    console.error("[inquiry] Supabase is not configured.");
    return { ok: false, message: `We couldn't send your request right now. ${contactFallback}` };
  }
  if (!(await readBooleanSetting("corporate_inquiries_open", true))) {
    return { ok: false, message: `Team training requests are paused right now. ${contactFallback}` };
  }

  const { data: rows, error } = await createAdminClient().rpc("submit_team_inquiry", {
    p_company_name: data.companyName,
    p_work_email: data.workEmail,
    p_team_size: data.teamSize,
    p_format: data.format,
    p_country_code: data.country,
    p_timeline: data.timeline,
    p_message: data.message ?? null,
    p_source: "website",
    p_utm_source: data.utmSource ?? null,
    p_utm_medium: data.utmMedium ?? null,
    p_utm_campaign: data.utmCampaign ?? null,
    p_source_path: meta.sourcePath,
    p_user_agent: meta.userAgent,
    p_ip_hash: meta.ipHash,
  });
  if (error) return mapDbError(error, "inquiry");

  const inquiryId = rows?.[0]?.inquiry_id;
  // After the response, so a slow email provider never delays or fails the form.
  if (inquiryId) after(() => notifyTeamInquiry(inquiryId, data));
  return { ok: true, data: undefined };
}
