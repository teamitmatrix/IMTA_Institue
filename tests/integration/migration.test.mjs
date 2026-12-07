// The real scripts/db.mjs against a real Postgres: backup, rehearsal, migrate, rollback.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const root = new URL("../../", import.meta.url);
const old = readdirSync(new URL("supabase/migrations/", root)).filter((f) => f.startsWith("20261118")).sort();
const backups = mkdtempSync(path.join(tmpdir(), "imta-backup-"));
let db;
let server;
let url;

before(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage;
    create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz);
    create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
    create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
    create table storage.buckets(id text primary key, name text, public bool, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(id uuid, bucket_id text);`);
  for (const file of old) await db.exec(readFileSync(new URL(`supabase/migrations/${file}`, root), "utf8"));
  // What production looks like today: the old copy and some real-looking rows.
  await db.exec(`update courses set description = 'x get you hired' where slug = 'ai-for-students';
    insert into applications(full_name,email,role_title,course_slug,country_code,learner_status,message) values
      ('Ayesha Khan','a@x.com','Analyst','prompt-engineering','PK','professional','Salam'),
      ('علی','b@x.com','Student','ai-for-students','SA','student',null);
    insert into corporate_inquiries(company_name,contact_name,work_email,country_code,company_size,training_interests,delivery_preference)
      values ('Co','Ab','c@x.com','PK','1000+','{team_upskilling}','either')`);
  server = new PGLiteSocketServer({ db, port: 0, host: "127.0.0.1" });
  await server.start();
  const address = server.getServerConn();
  url = `postgresql://postgres@${address}/postgres`;
});
after(async () => {
  await server.stop();
  await db.close();
});

const run = (...args) =>
  new Promise((resolve) => {
    execFile(
      process.execPath,
      ["scripts/db.mjs", ...args],
      { cwd: root, env: { ...process.env, NODE_OPTIONS: "", SUPABASE_DB_URL: url, DB_BACKUP_DIR: backups } },
      (error, stdout, stderr) => resolve({ code: error?.code ?? 0, out: stdout + stderr }),
    );
  });
const one = async (sql) => (await db.query(sql)).rows[0];
const catalog = async () =>
  JSON.stringify([
    (await db.query("select table_name, column_name, is_nullable, data_type from information_schema.columns where table_schema='public' order by 1, 2")).rows,
    (await db.query("select indexname from pg_indexes where schemaname='public' order by 1")).rows,
    (await db.query("select policyname, tablename, qual from pg_policies where schemaname='public' order by 2, 1")).rows,
    (await db.query("select proname from pg_proc where pronamespace='public'::regnamespace order by 1")).rows,
    (await db.query("select * from legacy_or_current_applications order by email")).rows,
  ]);

test("status lists exactly the eight new migrations", async () => {
  const { out } = await run("status");
  assert.equal(out.match(/2026112[3456]\d+_/g)?.length, 8, out);
  assert.doesNotMatch(out, /20261118/);
});

test("migrate needs --yes, and refuses without a fresh backup", async () => {
  assert.equal((await run("migrate")).code, 1);
  const { code, out } = await run("migrate", "--yes");
  assert.equal(code, 1);
  assert.match(out, /No backup from the last hour/);
  assert.equal((await one("select to_regclass('public.programs') t")).t, null);
});

test("backup holds every row and can be read back", async () => {
  const { code, out } = await run("backup");
  assert.equal(code, 0, out);
  const [file] = readdirSync(backups);
  const saved = JSON.parse(readFileSync(path.join(backups, file), "utf8"));
  assert.equal(saved.data.applications.length, 2);
  assert.ok(saved.data.applications.some((row) => row.full_name === "علی"));
  assert.equal(saved.data.courses.length, 10);
  assert.ok(saved.definitions.functions.some((f) => f.name.startsWith("submit_application")));
});

test("rehearsal runs everything and leaves no trace", async () => {
  const { code, out } = await run("rehearse");
  assert.equal(code, 0, out);
  assert.match(out, /Rehearsal only/);
  assert.equal((await one("select to_regclass('public.programs') t")).t, null);
  assert.equal((await one("select count(*)::int n from applications")).n, 2);
});

test("migrate keeps every old row, keeps the old form working, and runs once", async () => {
  await db.exec("create view legacy_or_current_applications as select full_name, email, message, status::text from applications");
  const before = await catalog();
  const { code, out } = await run("migrate", "--yes");
  assert.equal(code, 0, out);
  assert.match(out, /every old row kept/);
  assert.equal((await one("select count(*)::int n from legacy_applications")).n, 2);
  assert.equal((await one("select count(*)::int n from programs")).n, 2);
  assert.doesNotMatch((await one("select description d from courses where slug='ai-for-students'")).d, /hired/);
  await db.query("select * from submit_application('N N','n@x.com','r','prompt-engineering','PK','student',null,null,null,null)");
  assert.equal((await one("select count(*)::int n from legacy_applications")).n, 3);
  assert.match((await run("migrate", "--yes")).out, /Nothing to apply/);

  // Rollback: refused with data, exact without.
  await db.query(`select * from create_application(jsonb_build_object('program_id',(select id from programs where slug='professionals'),'full_name','P Q','email','p@x.com','whatsapp_e164','+923001234567','country_code','PK','profile_type','other','payment_method','bank','price_amount',14999,'price_currency','PKR','consent_terms',true))`);
  const refused = await run("rollback", "--yes");
  assert.equal(refused.code, 1);
  assert.match(refused.out, /hold real data/);
  await db.query("delete from applications");
  await db.query("delete from legacy_applications where email = 'n@x.com'");
  const undone = await run("rollback", "--yes");
  assert.equal(undone.code, 0, undone.out);
  assert.equal(await catalog(), before);
  await db.query("select * from submit_application('N N','n@x.com','r','prompt-engineering','PK','student',null,null,null,null)");
  assert.equal((await one("select count(*)::int n from applications")).n, 3);
});

test("a migration that fails half-way changes nothing", async () => {
  // The seventh migration creates `sessions`, so that one fails.
  await db.exec("create table sessions(id int); alter table sessions enable row level security");
  const { code, out } = await run("migrate", "--yes");
  assert.equal(code, 1);
  assert.match(out, /20261123000400_team_inquiries.sql … ok/);
  assert.match(out, /Nothing was changed/);
  assert.equal((await one("select to_regclass('public.programs') t")).t, null);
  assert.equal((await one("select count(*)::int n from applications")).n, 3);
});
