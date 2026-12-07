import Link from "next/link";
import { listApplications, PAGE_SIZE, parseFilters, readProgramRows } from "@/lib/admin/queries";
import { hearAboutOptions } from "@/lib/validations/enrollment";
import { formatMoney } from "@/lib/enrollment/money";
import { formatPakistanDateTime } from "@/lib/utils/pakistan-time";
import { applicationStatuses } from "@/types/enrollment";
import { AdminPage, Panel } from "@/components/admin/shell";
import { buttonClasses } from "@/components/ui/button";

export const metadata = { title: "Applications" };

const control = "h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-sm text-ink";

export default function ApplicationsPage({ searchParams }: PageProps<"/admin/applications">) {
  return (
    <AdminPage title="All applications" description="Search, filter and export every application.">
      {async (staff) => {
        const params = await searchParams;
        const filters = parseFilters(params);
        const page = Math.max(1, Math.min(1000, Number(params.page) || 1));
        const [programs, { rows, total }] = await Promise.all([readProgramRows(), listApplications(filters, page)]);
        const names = new Map(programs.map((p) => [p.id, `${p.name} (${p.cohort})`]));
        const query = new URLSearchParams(Object.entries(filters).filter((entry): entry is [string, string] => Boolean(entry[1])));
        const pageHref = (n: number) => `/admin/applications?${new URLSearchParams([...query, ["page", String(n)]])}`;

        const select = (name: string, label: string, value: string | undefined, options: [string, string][]) => (
          <label className="text-xs font-semibold text-ink-subtle">
            {label}
            <select name={name} defaultValue={value ?? ""} className={control}>
              <option value="">All</option>
              {options.map(([v, text]) => (
                <option key={v} value={v}>
                  {text}
                </option>
              ))}
            </select>
          </label>
        );
        const input = (name: string, label: string, value: string | undefined, type = "text") => (
          <label className="text-xs font-semibold text-ink-subtle">
            {label}
            <input name={name} type={type} defaultValue={value ?? ""} maxLength={100} className={control} />
          </label>
        );

        return (
          <>
            <Panel>
              <form method="get" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                <div className="col-span-2">{input("search", "Name, email, phone, reference or transaction ID", filters.search, "search")}</div>
                {select("program", "Program", filters.program, [...names])}
                {select("status", "Status", filters.status, applicationStatuses.map((s) => [s, s]))}
                {select("region", "Region", filters.region, [["PK", "Pakistan"], ["INTL", "International"]])}
                {select("method", "Payment", filters.method, ["bank", "jazzcash", "easypaisa", "stripe", "none"].map((m) => [m, m]))}
                {select("source", "Heard about us", filters.source, hearAboutOptions.map((s) => [s, s]))}
                {input("campaign", "UTM campaign", filters.campaign)}
                {input("from", "From", filters.from, "date")}
                {input("to", "To", filters.to, "date")}
                <div className="col-span-2 flex flex-wrap gap-2 lg:col-span-5">
                  <button type="submit" className={buttonClasses({ size: "sm" })}>
                    Show
                  </button>
                  <Link href="/admin/applications" prefetch={false} className={buttonClasses({ size: "sm", variant: "outline" })}>
                    Clear
                  </Link>
                  <a href={`/admin/applications/export?${query}`} className={buttonClasses({ size: "sm", variant: "outline" })}>
                    Export CSV
                  </a>
                  {staff.role === "admin" ? (
                    <a href={`/admin/applications/export?${new URLSearchParams([...query, ["scholarship", "1"]])}`} className={buttonClasses({ size: "sm", variant: "outline" })}>
                      Export with scholarship notes
                    </a>
                  ) : null}
                </div>
              </form>
            </Panel>

            <p className="mt-6 text-sm text-ink-muted">
              {total} {total === 1 ? "application" : "applications"}
            </p>
            <div className="mt-2 overflow-x-auto rounded-2xl border border-line bg-surface">
              <table className="w-full min-w-[52rem] text-left text-sm">
                <thead className="border-b border-line text-ink-subtle">
                  <tr>
                    {["Reference", "Name", "Program", "Status", "Price", "Source", "Applied"].map((h) => (
                      <th key={h} scope="col" className="px-4 py-3 font-semibold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-3">
                        <Link href={`/admin/applications/${a.id}`} prefetch={false} className="font-semibold text-brand underline underline-offset-2">
                          {a.public_ref}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <span className="block font-medium text-ink">{a.full_name}</span>
                        <span className="text-ink-subtle">{a.email}</span>
                      </td>
                      <td className="px-4 py-3">{names.get(a.program_id)}</td>
                      <td className="px-4 py-3">{a.status}</td>
                      <td className="px-4 py-3">{formatMoney(a.price_currency, Number(a.price_amount))}</td>
                      <td className="px-4 py-3">{[a.source, a.utm_campaign].filter(Boolean).join(" / ") || "–"}</td>
                      <td className="whitespace-nowrap px-4 py-3">{formatPakistanDateTime(a.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex gap-2">
              {page > 1 ? <Link href={pageHref(page - 1)} prefetch={false} className={buttonClasses({ size: "sm", variant: "outline" })}>Newer</Link> : null}
              {page * PAGE_SIZE < total ? <Link href={pageHref(page + 1)} prefetch={false} className={buttonClasses({ size: "sm", variant: "outline" })}>Older</Link> : null}
            </div>
          </>
        );
      }}
    </AdminPage>
  );
}
