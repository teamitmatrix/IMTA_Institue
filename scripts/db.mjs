/**
 * Database backup and migrations. Reads SUPABASE_DB_URL from .env.local.
 *
 *   npm run db -- status              what is applied (read-only)
 *   npm run db -- backup              save every row and definition to backups/ (read-only)
 *   npm run db -- rehearse            run the pending migrations, check, then undo everything
 *   npm run db -- migrate --yes       the same, and keep it; needs a backup from the last hour
 *   npm run db -- rollback --yes      remove the enrolment tables again; refused once they hold data
 *
 * Migrations run in ONE transaction: if any step fails, nothing changes.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const migrationsDir = path.join(root, "supabase/migrations");
const backupsDir = process.env.DB_BACKUP_DIR ?? path.join(root, "backups");

/** How to tell, from the database itself, that a migration is already there. */
const marks = {
  "20261118000100_foundation.sql": "select to_regtype('public.submission_status') is not null as done",
  "20261118000200_courses.sql": "select to_regclass('public.courses') is not null as done",
  "20261118000300_cohort_information.sql": "select to_regclass('public.cohort_information') is not null as done",
  "20261118000400_site_settings.sql": "select to_regclass('public.site_settings') is not null as done",
  "20261118000500_applications.sql": "select to_regprocedure('public.submit_application(text,text,text,text,text,public.learner_status,text,text,text,text)') is not null as done",
  "20261118000600_corporate_inquiries.sql": "select to_regclass('public.corporate_inquiries') is not null as done",
  "20261118000700_rate_limits.sql": "select to_regclass('public.rate_limit_events') is not null as done",
  "20261118000800_seed_courses.sql": "select to_regclass('public.courses') is not null as done",
  "20261123000100_enrollment_settings.sql": "select to_regclass('public.programs') is not null as done",
  "20261123000200_legacy_applications.sql": "select to_regclass('public.legacy_applications') is not null as done",
  "20261123000300_enrollment_applications.sql": "select to_regclass('public.payment_proofs') is not null as done",
  "20261123000400_team_inquiries.sql": "select exists(select 1 from information_schema.columns where table_schema='public' and table_name='corporate_inquiries' and column_name='team_size') as done",
  "20261123000500_enrollment_storage.sql": "select exists(select 1 from storage.buckets where id='payment-proofs') as done",
  "20261124000100_soften_course_copy.sql": "select not exists(select 1 from public.courses where description like '%get you hired%' or description like '%employers now ask%') as done",
  "20261125000100_admin.sql": "select to_regclass('public.staff_log') is not null as done",
  "20261126000100_teachers.sql": "select to_regclass('public.teacher_assignments') is not null as done",
};

async function connect() {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) throw new Error("SUPABASE_DB_URL is not set in .env.local.");
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  const client = new pg.Client({ connectionString: url, ssl: local ? false : { rejectUnauthorized: false }, connectionTimeoutMillis: 20_000 });
  await client.connect();
  return client;
}

async function pending(client) {
  const list = [];
  for (const file of readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort()) {
    if (!marks[file]) throw new Error(`Add a check for ${file} to scripts/db.mjs.`);
    // The seed and copy checks need the courses table to exist.
    const done = await client.query(marks[file]).then((r) => r.rows[0].done, () => false);
    if (!done) list.push(file);
  }
  return list;
}

const tablesSql = "select tablename from pg_tables where schemaname = 'public' order by 1";

/** Everything needed to see, compare or rebuild the public schema's contents. */
async function snapshot(client) {
  const rows = async (sql) => (await client.query(sql)).rows;
  const data = {};
  for (const { tablename } of await rows(tablesSql)) data[tablename] = await rows(`select to_jsonb(t) as row from public."${tablename}" t`).then((r) => r.map((x) => x.row));
  return {
    takenAt: new Date().toISOString(),
    data,
    definitions: {
      columns: await rows("select table_name, column_name, data_type, udt_name, is_nullable, column_default from information_schema.columns where table_schema = 'public' order by 1, ordinal_position"),
      constraints: await rows("select conrelid::regclass::text as table, conname, pg_get_constraintdef(oid) as definition from pg_constraint where connamespace = 'public'::regnamespace order by 1, 2"),
      indexes: await rows("select indexname, indexdef from pg_indexes where schemaname = 'public' order by 1"),
      functions: await rows("select p.oid::regprocedure::text as name, pg_get_functiondef(p.oid) as definition from pg_proc p where pronamespace = 'public'::regnamespace and prokind = 'f' order by 1"),
      policies: await rows("select tablename, policyname, cmd, roles::text, qual, with_check from pg_policies where schemaname = 'public' order by 1, 2"),
      triggers: await rows("select tgrelid::regclass::text as table, tgname, pg_get_triggerdef(oid) as definition from pg_trigger where not tgisinternal and tgrelid in (select oid from pg_class where relnamespace = 'public'::regnamespace) order by 1, 2"),
    },
  };
}

const counts = (shot) => Object.fromEntries(Object.entries(shot.data).map(([table, rows]) => [table, rows.length]));

async function backup(client) {
  await client.query("begin isolation level repeatable read read only");
  const shot = await snapshot(client);
  await client.query("commit");
  const text = JSON.stringify(shot, null, 1);
  mkdirSync(backupsDir, { recursive: true });
  const file = path.join(backupsDir, `backup-${shot.takenAt.replace(/[:.]/g, "-")}.json`);
  writeFileSync(file, text, { mode: 0o600 });
  // Read it back: a backup that can't be read is not a backup.
  const check = JSON.parse(readFileSync(file, "utf8"));
  if (JSON.stringify(counts(check)) !== JSON.stringify(counts(shot))) throw new Error("The backup file doesn't match the database.");
  console.log(`Backup: ${file}`);
  console.log(`SHA-256: ${createHash("sha256").update(text).digest("hex")}`);
  console.table(counts(shot));
}

function recentBackup() {
  try {
    return readdirSync(backupsDir).some((f) => f.startsWith("backup-") && Date.now() - statSync(path.join(backupsDir, f)).mtimeMs < 3_600_000);
  } catch {
    return false;
  }
}

/** Old rows must survive unchanged, under their new table name. */
async function verify(client, before) {
  const after = await snapshot(client);
  const renamed = { applications: "legacy_applications" };
  const wasRenamed = !("legacy_applications" in before.data) && "applications" in before.data;
  for (const [table, rows] of Object.entries(before.data)) {
    const now = after.data[wasRenamed ? (renamed[table] ?? table) : table];
    if (!now) throw new Error(`Table ${table} is missing after the migration.`);
    if (now.length < rows.length) throw new Error(`${table} lost rows: ${rows.length} → ${now.length}`);
    if (["courses", "site_settings"].includes(table)) continue; // changed on purpose
    const key = (row) => JSON.stringify(row.id ?? row.slug ?? row);
    const byKey = new Map(now.map((row) => [key(row), row]));
    for (const row of rows) {
      const kept = byKey.get(key(row));
      for (const [column, value] of Object.entries(row)) {
        if (JSON.stringify(kept?.[column]) !== JSON.stringify(value)) throw new Error(`${table} ${key(row)}: ${column} changed.`);
      }
    }
  }
  const unprotected = (await client.query("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity")).rows;
  if (unprotected.length) throw new Error(`Row-level security is off: ${unprotected.map((r) => r.relname).join(", ")}`);
  const open = (await client.query("select id from storage.buckets where id in ('payment-proofs', 'student-ids') and public")).rows;
  if (open.length) throw new Error("A private bucket is public.");
  return after;
}

async function migrate(client, keep) {
  const list = await pending(client);
  if (list.length === 0) return console.log("Nothing to apply.");
  if (keep && !recentBackup()) throw new Error("No backup from the last hour. Run `npm run db -- backup` first.");
  await client.query("begin");
  try {
    await client.query("set local lock_timeout = '10s'");
    const before = await snapshot(client);
    for (const file of list) {
      process.stdout.write(`  ${file} … `);
      await client.query(readFileSync(path.join(migrationsDir, file), "utf8"));
      console.log("ok");
    }
    const after = await verify(client, before);
    console.log("Checks passed: every old row kept, row-level security on everywhere, buckets private.");
    console.table(counts(after));
    await client.query(keep ? "commit" : "rollback");
    console.log(keep ? "Applied." : "Rehearsal only: everything was undone.");
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw new Error(`${error.message}\nNothing was changed.`);
  }
}

async function rollback(client) {
  if (!recentBackup()) throw new Error("No backup from the last hour. Run `npm run db -- backup` first.");
  await client.query("begin");
  try {
    await client.query(readFileSync(path.join(root, "supabase/rollback/enrollment.sql"), "utf8"));
    await client.query("commit");
    console.log("Rolled back.");
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw new Error(`${error.message}\nNothing was changed.`);
  }
}

const [command, flag] = process.argv.slice(2);
const needsYes = ["migrate", "rollback"].includes(command);
if (!["status", "backup", "rehearse", "migrate", "rollback"].includes(command) || (needsYes && flag !== "--yes")) {
  console.error(needsYes ? `This changes the database. Run: npm run db -- ${command} --yes` : "Use: status | backup | rehearse | migrate --yes | rollback --yes");
  process.exit(1);
}
let client;
try {
  client = await connect();
  if (command === "status") console.log("Pending:", (await pending(client)).join("\n         ") || "none");
  else if (command === "backup") await backup(client);
  else if (command === "rollback") await rollback(client);
  else await migrate(client, command === "migrate");
} catch (error) {
  console.error(`\nFailed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client?.end().catch(() => {});
}
