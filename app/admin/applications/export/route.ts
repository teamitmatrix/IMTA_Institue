import { getStaff } from "@/lib/admin/auth";
import { toCsv } from "@/lib/admin/csv";
import { exportApplications, parseFilters, readProgramRows } from "@/lib/admin/queries";
import { logStaffAction } from "@/lib/admin/review";

/** CSV of the filtered list. Scholarship details only for an Admin who asks for them. */
export async function GET(request: Request): Promise<Response> {
  const staff = await getStaff();
  if (!staff) return new Response("Please sign in", { status: 401 });
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const withScholarship = params.scholarship === "1";
  if (withScholarship && staff.role !== "admin") return new Response("Admins only", { status: 403 });

  const [rows, programs] = await Promise.all([exportApplications(parseFilters(params)), readProgramRows()]);
  const names = new Map(programs.map((p) => [p.id, `${p.name} (${p.cohort})`]));
  const header = [
    "Reference", "Program", "Name", "Email", "WhatsApp", "Country", "Region", "Status", "Payment method", "Price", "Currency", "Code",
    "Profile", "Role / company", "University", "Source", "UTM source", "UTM medium", "UTM campaign", "WhatsApp updates", "Applied", "Confirmed",
    ...(withScholarship ? ["Scholarship", "Scholarship reference", "Scholarship note"] : []),
  ];
  const csv = toCsv(
    header,
    rows.map((a) => [
      a.public_ref, names.get(a.program_id), a.full_name, a.email, a.whatsapp_e164, a.country_code, a.region, a.status,
      // Without scholarship details, nothing in the row gives a scholarship away.
      a.is_scholarship && !withScholarship ? "" : a.payment_method,
      a.is_scholarship && !withScholarship ? "" : a.price_amount,
      a.price_currency, a.discount_code, a.profile_type, a.role_company, a.university, a.source, a.utm_source, a.utm_medium, a.utm_campaign,
      a.consent_whatsapp_updates ? "yes" : "no", a.created_at, a.confirmed_at,
      ...(withScholarship ? [a.is_scholarship ? "yes" : "no", a.scholarship_reference, a.scholarship_note] : []),
    ]),
  );
  await logStaffAction(staff.email, withScholarship ? "Exported applications with scholarship notes" : "Exported applications", `${rows.length} rows`);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="imta-applications.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
