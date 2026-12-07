import "server-only";
import { queueMessage, deliverMessages } from "@/lib/notifications/outbox";
import { readTextSetting } from "@/lib/notifications/settings";
import type { TeamInquiryData } from "@/lib/validations/team-inquiry";

/**
 * Emails a new team lead to its own inbox (`team_inquiry_email` in Settings).
 * The lead stays visible as "queued" when no inbox is set, and a refreshed
 * inquiry never alerts twice.
 */
export async function notifyTeamInquiry(inquiryId: string, lead: TeamInquiryData): Promise<void> {
  try {
    const id = await queueMessage({
      corporate_inquiry_id: inquiryId,
      audience: "admin",
      channel: "email",
      template: "admin_team_inquiry",
      recipient: await readTextSetting("team_inquiry_email"),
      subject: `[Team training] ${lead.companyName.replace(/\s+/g, " ")} (${lead.teamSize})`,
      body: [
        `Company: ${lead.companyName}`,
        `Work email: ${lead.workEmail}`,
        `Team size: ${lead.teamSize}`,
        `Format: ${lead.format === "on_site" ? "On-site" : "Online"}`,
        `Country: ${lead.country}`,
        `Timeline: ${lead.timeline}`,
        `Notes: ${lead.message ?? "None"}`,
      ].join("\n"),
      dedupe_key: `${inquiryId}:admin_team_inquiry:email`,
    });
    if (id) await deliverMessages([id]);
  } catch (error) {
    console.error("[inquiry] notification failed:", error instanceof Error ? error.message : error);
  }
}
