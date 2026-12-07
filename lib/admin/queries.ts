import "server-only";
import type { Database } from "@/types/database";
import { applicationStatuses, type ApplicationStatus } from "@/types/enrollment";
import { createAdminClient } from "@/lib/supabase/admin";
import { extractionSchema, looksGood, normalizeTransactionId, type Extraction } from "@/lib/payments/checks";
import { PROOF_BUCKET } from "@/lib/payments/proofs";

type Tables = Database["public"]["Tables"];
export type Application = Tables["applications"]["Row"];
export type Proof = Tables["payment_proofs"]["Row"];
export type Message = Tables["messages"]["Row"];
export type ProgramRow = Tables["programs"]["Row"];

export const QUEUE: ApplicationStatus[] = ["needs_review", "info_requested", "scholarship_review"];
export const PAGE_SIZE = 50;
/** Signed links die after 10 minutes. */
const VIEW_SECONDS = 600;

export function check<T>(result: { data: T | null; error: { message: string } | null }, what: string): T {
  if (result.error || result.data === null) throw new Error(`${what} could not be read: ${result.error?.message ?? "no data"}`);
  return result.data;
}

/** Reads every row, past the API's 1000-row page limit. */
export async function readAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>, what: string): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const batch = check(await page(from, from + 999), what);
    rows.push(...batch);
    if (batch.length < 1000) return rows;
  }
}

export async function signedUrls(bucket: string, paths: string[]): Promise<Map<string, string>> {
  if (paths.length === 0) return new Map();
  const { data, error } = await createAdminClient().storage.from(bucket).createSignedUrls(paths, VIEW_SECONDS);
  if (error) {
    console.error("[admin] files could not be signed:", error.message);
    return new Map();
  }
  return new Map(data.flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl] as const] : [])));
}

export function readExtraction(proof: Pick<Proof, "extracted"> | undefined): Extraction | null {
  const parsed = extractionSchema.safeParse(proof?.extracted);
  return parsed.success ? parsed.data : null;
}

export async function readProgramRows(): Promise<ProgramRow[]> {
  return check(await createAdminClient().from("programs").select("*").order("slug").order("cohort"), "programs");
}

export interface ProofView {
  proof: Proof;
  extraction: Extraction | null;
  looksGood: boolean;
  url: string | null;
  isPdf: boolean;
}

async function readProofs(applicationIds: string[]): Promise<Map<string, ProofView[]>> {
  const views = new Map<string, ProofView[]>();
  if (applicationIds.length === 0) return views;
  const proofs = check(
    await createAdminClient().from("payment_proofs").select("*").in("application_id", applicationIds).order("uploaded_at", { ascending: false }),
    "proofs",
  );
  const urls = await signedUrls(PROOF_BUCKET, proofs.flatMap((p) => p.file_path ?? []));
  for (const proof of proofs) {
    const extraction = readExtraction(proof);
    views.set(proof.application_id, [
      ...(views.get(proof.application_id) ?? []),
      {
        proof,
        extraction,
        looksGood: proof.processed_at !== null && looksGood(extraction, proof.flags),
        url: proof.file_path ? (urls.get(proof.file_path) ?? null) : null,
        isPdf: proof.file_path?.endsWith(".pdf") ?? false,
      },
    ]);
  }
  return views;
}

export interface QueueItem {
  application: Application;
  program: string;
  latestProof: ProofView | null;
}

/** Waiting for a decision, oldest first. */
export async function readQueue(): Promise<QueueItem[]> {
  const admin = createAdminClient();
  const [applications, programs] = await Promise.all([
    admin.from("applications").select("*").in("status", QUEUE).order("status_changed_at").limit(100),
    readProgramRows(),
  ]);
  const rows = check(applications, "queue");
  const proofs = await readProofs(rows.map((row) => row.id));
  const names = new Map(programs.map((p) => [p.id, p.name]));
  return rows.map((application) => ({
    application,
    program: names.get(application.program_id) ?? "",
    latestProof: proofs.get(application.id)?.[0] ?? null,
  }));
}

export async function readCounters() {
  const admin = createAdminClient();
  const programs = (await readProgramRows()).filter((p) => p.is_current);
  const [confirmed, pending, unsent] = await Promise.all([
    readAll(
      (from, to) => admin.from("applications").select("program_id, is_scholarship, price_amount, price_currency").eq("status", "confirmed").order("id").range(from, to),
      "confirmed applications",
    ),
    admin.from("applications").select("id", { count: "exact", head: true }).in("status", QUEUE),
    admin.from("messages").select("id", { count: "exact", head: true }).in("status", ["queued", "failed"]),
  ]);
  if (pending.error || unsent.error) throw new Error("counters could not be read");

  const revenue = new Map<string, number>();
  for (const row of confirmed) {
    const amount = Number(row.price_amount);
    if (amount > 0) revenue.set(row.price_currency, (revenue.get(row.price_currency) ?? 0) + amount);
  }
  return {
    pending: pending.count ?? 0,
    unsent: unsent.count ?? 0,
    revenue: [...revenue].map(([currency, amount]) => ({ currency, amount })).sort((a, b) => a.currency.localeCompare(b.currency)),
    programs: programs.map((p) => {
      const mine = confirmed.filter((row) => row.program_id === p.id);
      return {
        name: p.name,
        confirmed: mine.length,
        seatLimit: p.seat_limit,
        scholarships: mine.filter((row) => row.is_scholarship).length,
        scholarshipLimit: p.scholarship_limit,
      };
    }),
  };
}

export async function readDetail(id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const admin = createAdminClient();
  const { data: application, error } = await admin.from("applications").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`application could not be read: ${error.message}`);
  if (!application) return null;

  const [program, proofs, messages, statusLog, staffLog, idUrls] = await Promise.all([
    admin.from("programs").select("*").eq("id", application.program_id).single(),
    readProofs([id]),
    admin.from("messages").select("*").eq("application_id", id).order("created_at", { ascending: false }).limit(100),
    admin.from("status_log").select("*").eq("application_id", id).order("id"),
    admin.from("staff_log").select("*").eq("application_id", id).order("id"),
    signedUrls("student-ids", application.student_id_path ? [application.student_id_path] : []),
  ]);
  return {
    application,
    program: check(program, "program"),
    proofs: proofs.get(id) ?? [],
    messages: check(messages, "messages"),
    statusLog: check(statusLog, "status log"),
    staffLog: check(staffLog, "staff log"),
    studentIdUrl: application.student_id_path ? (idUrls.get(application.student_id_path) ?? null) : null,
  };
}

// ── All applications ────────────────────────────────────────────────────────
export interface Filters {
  program?: string;
  status?: ApplicationStatus;
  region?: "PK" | "INTL";
  method?: string;
  from?: string;
  to?: string;
  source?: string;
  campaign?: string;
  search?: string;
}

/** Filters from the URL; anything unexpected is ignored. */
export function parseFilters(params: Record<string, string | string[] | undefined>): Filters {
  const one = (key: string) => {
    const value = params[key];
    const text = (Array.isArray(value) ? value[0] : value)?.trim().slice(0, 100);
    return text || undefined;
  };
  const day = (key: string) => (/^\d{4}-\d{2}-\d{2}$/.test(one(key) ?? "") ? one(key) : undefined);
  const region = one("region");
  const method = one("method");
  return {
    program: /^[0-9a-f-]{36}$/.test(one("program") ?? "") ? one("program") : undefined,
    status: applicationStatuses.find((s) => s === one("status")),
    region: region === "PK" || region === "INTL" ? region : undefined,
    method: ["bank", "jazzcash", "easypaisa", "stripe", "none"].find((m) => m === method),
    from: day("from"),
    to: day("to"),
    source: one("source"),
    campaign: one("campaign"),
    search: one("search"),
  };
}

/** Search text that is safe inside a PostgREST filter: only letters, digits and a few signs stay. */
export function safeSearch(text: string): string {
  return text.replace(/[^\p{L}\p{N}@.+ _-]/gu, "").trim();
}

/** Wrapped in an object: a bare query is awaitable and would run too early. */
async function filtered(filters: Filters) {
  const admin = createAdminClient();
  let query = admin.from("applications").select("*", { count: "exact" });
  if (filters.program) query = query.eq("program_id", filters.program);
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.region) query = query.eq("region", filters.region);
  if (filters.method) query = query.eq("payment_method", filters.method as Application["payment_method"]);
  if (filters.from) query = query.gte("created_at", `${filters.from}T00:00:00+05:00`);
  if (filters.to) query = query.lt("created_at", new Date(Date.parse(`${filters.to}T00:00:00+05:00`) + 86_400_000).toISOString());
  if (filters.source) query = query.eq("source", filters.source);
  if (filters.campaign) query = query.eq("utm_campaign", filters.campaign);

  const search = filters.search ? safeSearch(filters.search) : "";
  if (search) {
    const pattern = `"%${search.replaceAll("_", "\\_")}%"`;
    const conditions = ["full_name", "email", "whatsapp_e164", "public_ref"].map((column) => `${column}.ilike.${pattern}`);
    const transaction = normalizeTransactionId(search);
    if (transaction) {
      const { data } = await admin.from("payment_proofs").select("application_id").eq("extracted->>transaction_id", transaction).limit(50);
      if (data?.length) conditions.push(`id.in.(${data.map((row) => row.application_id).join(",")})`);
    }
    query = query.or(conditions.join(","));
  }
  return { query };
}

export async function listApplications(filters: Filters, page: number) {
  const { query } = await filtered(filters);
  const from = (page - 1) * PAGE_SIZE;
  const { data, count, error } = await query.order("created_at", { ascending: false }).range(from, from + PAGE_SIZE - 1);
  if (error) throw new Error(`applications could not be read: ${error.message}`);
  return { rows: data, total: count ?? 0 };
}

export async function exportApplications(filters: Filters): Promise<Application[]> {
  return readAll(async (from, to) => (await filtered(filters)).query.order("created_at").order("id").range(from, to), "applications");
}

export async function readUnsentMessages() {
  return check(
    await createAdminClient().from("messages").select("*").in("status", ["queued", "failed"]).order("created_at", { ascending: false }).limit(200),
    "messages",
  );
}

export async function readTeamInquiries() {
  return check(await createAdminClient().from("corporate_inquiries").select("*").order("created_at", { ascending: false }).limit(200), "team inquiries");
}

export async function readSettings() {
  const admin = createAdminClient();
  const [settings, accounts, codes, sessions, staff, log, programs] = await Promise.all([
    admin.from("site_settings").select("key, value"),
    admin.from("payment_accounts").select("*").order("method").order("created_at"),
    admin.from("discount_codes").select("*").order("created_at", { ascending: false }),
    admin.from("sessions").select("*").order("starts_at"),
    admin.from("staff_members").select("*").order("email"),
    admin.from("staff_log").select("*").is("application_id", null).order("id", { ascending: false }).limit(50),
    readProgramRows(),
  ]);
  return {
    values: new Map(check(settings, "settings").map((row) => [row.key, row.value])),
    accounts: check(accounts, "accounts"),
    codes: check(codes, "codes"),
    sessions: check(sessions, "sessions"),
    staff: check(staff, "staff"),
    log: check(log, "log"),
    programs,
  };
}
