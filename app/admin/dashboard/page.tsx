import { readDashboard } from "@/lib/admin/people";
import { AdminPage } from "@/components/admin/shell";
import { DashboardView } from "@/components/admin/dashboard-view";

export const metadata = { title: "Dashboard" };

/** Everything at a glance: who paid, whose fee is pending, students and their teachers. */
export default function DashboardPage() {
  return (
    <AdminPage title="Dashboard" description="Fees, students and teachers at a glance. Times are Pakistan time.">
      {async () => <DashboardView d={await readDashboard()} now={new Date()} />}
    </AdminPage>
  );
}
