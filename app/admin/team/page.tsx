import { readTeamInquiries } from "@/lib/admin/queries";
import { formatPakistanDateTime } from "@/lib/utils/pakistan-time";
import { AdminPage, Facts, Panel } from "@/components/admin/shell";

export const metadata = { title: "Team leads" };

export default function TeamPage() {
  return (
    <AdminPage title="Team-training leads" description="Companies asking about training for their teams.">
      {async () => {
        const leads = await readTeamInquiries();
        return (
          <>
            {leads.length === 0 ? <Panel>No leads yet.</Panel> : null}
            <ul className="grid gap-4 lg:grid-cols-2">
              {leads.map((lead) => (
                <li key={lead.id}>
                  <Panel title={lead.company_name} className="h-full">
                    <Facts
                      rows={[
                        ["Work email", lead.work_email],
                        ["Contact", lead.contact_name],
                        ["Team size", lead.team_size ?? lead.company_size],
                        ["Format", lead.delivery_preference],
                        ["Country", lead.country_code],
                        ["Timeline", lead.timeline],
                        ["Campaign", [lead.utm_source, lead.utm_medium, lead.utm_campaign].filter(Boolean).join(" / ")],
                        ["Received", formatPakistanDateTime(lead.created_at)],
                        ["Notes", lead.message],
                      ]}
                    />
                  </Panel>
                </li>
              ))}
            </ul>
          </>
        );
      }}
    </AdminPage>
  );
}
