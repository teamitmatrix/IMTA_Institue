// A local stand-in for Supabase (real Postgres through PGlite, plus the small
// part of PostgREST and Storage the app uses), Stripe, Claude, Resend and
// WhatsApp. Tests never reach a real service.
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";

const migrations = new URL("../../../supabase/migrations/", import.meta.url);

/** Postgres with Supabase's roles and every migration applied, in order. */
export async function createDatabase({ before } = {}) {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage;
    create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz);
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('test.jwt', true), ''), '{}')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create table storage.buckets(id text primary key, name text, public bool, file_size_limit bigint, allowed_mime_types text[]);
    grant usage on schema public, auth to anon, authenticated, service_role;
    grant execute on all functions in schema auth to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`);
  for (const file of readdirSync(migrations).sort()) {
    if (before?.[file]) await db.exec(before[file]);
    await db.transaction((tx) => tx.exec(readFileSync(new URL(file, migrations), "utf8")));
  }
  return db;
}

const readBody = (request) =>
  new Promise((resolve) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => resolve(Buffer.concat(chunks)));
  });

const toParam = (value) => (value !== null && typeof value === "object" && !Array.isArray(value) ? JSON.stringify(value) : value);

/** Splits a PostgREST list on commas that are not inside quotes or brackets. */
function splitList(text) {
  const parts = [];
  let depth = 0;
  let quoted = false;
  let part = "";
  for (const char of text) {
    if (char === '"') quoted = !quoted;
    if (!quoted && char === "(") depth++;
    if (!quoted && char === ")") depth--;
    if (char === "," && depth === 0 && !quoted) {
      parts.push(part);
      part = "";
    } else part += char;
  }
  return [...parts, part];
}

/** One PostgREST condition as SQL. */
function condition(column, expression, params) {
  let rest = expression;
  let not = "";
  if (rest.startsWith("not.")) {
    not = "not ";
    rest = rest.slice(4);
  }
  const dot = rest.indexOf(".");
  const operator = rest.slice(0, dot);
  const value = rest.slice(dot + 1);
  const field = column.includes("->>") ? column.replace(/->>(.+)/, "->>'$1'") : column;
  const cast = /(_at|^at)$/.test(field) ? "timestamptz" : /_date$/.test(field) ? "date" : field === "attempts" ? "int" : "text";
  const comparison = { eq: "=", neq: "<>", lt: "<", lte: "<=", gt: ">", gte: ">=" }[operator];
  if (comparison) {
    params.push(value);
    return `${not}(${field})::${cast} ${comparison} $${params.length}::text::${cast}`;
  }
  if (operator === "is") return `${not}(${field} is ${value})`;
  if (operator === "in") {
    params.push(splitList(value.slice(1, -1)).map((item) => item.replaceAll('"', "")));
    return `${not}(${field}::text = any($${params.length}))`;
  }
  if (operator === "ilike") {
    params.push(value.replace(/^"|"$/g, ""));
    return `${not}(${field}::text ilike $${params.length})`;
  }
  throw new Error(`unsupported filter ${column}=${expression}`);
}

export async function startBackend() {
  const db = await createDatabase();
  const files = new Map();
  const checkouts = new Map();
  const state = { calls: [], receipt: null, emailFails: false, files, checkouts };

  const handle = async (request, response) => {
    const url = new URL(request.url, "http://local");
    const path = url.pathname;
    const body = await readBody(request);
    const json = () => JSON.parse(body.toString() || "{}");
    const send = (status, data, headers = {}) => {
      response.writeHead(status, { "content-type": "application/json", ...headers });
      response.end(JSON.stringify(data));
    };
    try {
      // ── OpenAI (receipt reading), Resend, WhatsApp, Stripe ──
      if (path === "/openai/v1/responses") {
        state.calls.push({ ai: json() });
        if (!state.receipt) return send(400, { error: { code: "invalid_request_error", message: "unreadable" } });
        return send(200, {
          id: "resp_1",
          object: "response",
          status: "completed",
          output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text: JSON.stringify(state.receipt) }] }],
        });
      }
      if (path === "/resend") {
        state.calls.push({ email: json() });
        return state.emailFails ? send(500, {}) : send(200, { id: "email_1" });
      }
      if (path === "/whatsapp") {
        state.calls.push({ whatsapp: json() });
        return send(200, { messages: [{ id: `wa_${state.calls.length}` }] });
      }
      if (path.startsWith("/stripe")) {
        state.calls.push({ stripe: `${request.method} ${path.slice(7)}`, form: Object.fromEntries(new URLSearchParams(body.toString())) });
        const match = path.match(/sessions\/(cs_\w+)(\/expire)?$/);
        if (match) {
          const session = checkouts.get(match[1]);
          if (match[2]) session.status = "expired";
          return send(200, session);
        }
        const id = `cs_${checkouts.size + 1}`;
        checkouts.set(id, { id, object: "checkout.session", status: "open", url: `https://checkout.test/${id}` });
        return send(200, checkouts.get(id));
      }

      // ── Storage ──
      if (path.startsWith("/storage/v1/object/list/")) {
        const bucket = path.slice("/storage/v1/object/list/".length);
        const names = [...files.keys()].filter((key) => key.startsWith(`${bucket}/${json().prefix}`));
        return send(200, names.map((key) => ({ name: key.split("/").at(-1), created_at: "2026-01-01T00:00:00Z" })));
      }
      if (path.startsWith("/storage/v1/object/sign/")) {
        const { paths, expiresIn } = json();
        state.calls.push({ signed: path, expiresIn });
        const signedURL = "/object/sign/private?token=short-lived";
        return send(200, paths ? paths.map((p) => ({ path: p, signedURL, error: null })) : { signedURL });
      }
      if (path.startsWith("/storage/v1/object/")) {
        const key = path.replace(/^\/storage\/v1\/object\/(authenticated\/)?/, "");
        if (request.method === "DELETE") {
          for (const prefix of json().prefixes) files.delete(`${key}/${prefix}`);
          return send(200, []);
        }
        // Like Supabase: nothing in a private bucket opens without the secret key.
        const allowed = String(request.headers.apikey ?? request.headers.authorization ?? "").includes("secret");
        if (key.startsWith("public/") || !allowed || !files.has(key)) return send(400, { message: "Object not found" });
        response.writeHead(200, { "content-type": "application/octet-stream" });
        return response.end(files.get(key));
      }

      // ── Database ──
      const role = String(request.headers.apikey ?? "").includes("secret") ? "service_role" : "anon";
      const run = async (sql, params) => {
        await db.exec(`set role ${role}`);
        try {
          return (await db.query(sql, params)).rows;
        } finally {
          await db.exec("reset role");
        }
      };
      const rpc = path.match(/^\/rest\/v1\/rpc\/(\w+)$/);
      if (rpc) {
        const entries = Object.entries(json());
        const args = entries.map(([name], i) => `${name} => $${i + 1}`).join(",");
        const rows = await run(`select * from public.${rpc[1]}(${args})`, entries.map(([, v]) => (v !== null && typeof v === "object" ? JSON.stringify(v) : v)));
        const scalar = rows[0] && Object.keys(rows[0]).length === 1 && rpc[1] in rows[0];
        return send(200, scalar ? rows[0][rpc[1]] : rows);
      }

      const table = path.match(/^\/rest\/v1\/(\w+)$/)[1];
      const params = [];
      const where = [];
      let order = "";
      let page = "";
      for (const [key, value] of url.searchParams) {
        if (["select", "columns", "on_conflict"].includes(key)) continue;
        if (key === "order") order = ` order by ${value.split(",").map((o) => o.replace(/\.(asc|desc).*/, " $1")).join(",")}`;
        else if (key === "limit" || key === "offset") page += ` ${key} ${Number(value)}`;
        else if (key === "or") {
          const parts = splitList(value.slice(1, -1)).map((part) => {
            const dot = part.indexOf(".");
            return condition(part.slice(0, dot), part.slice(dot + 1), params);
          });
          where.push(`(${parts.join(" or ")})`);
        } else where.push(condition(key, value, params));
      }
      const clause = where.length ? ` where ${where.join(" and ")}` : "";
      let rows = [];
      if (request.method === "POST") {
        for (const row of [json()].flat()) {
          const keys = Object.keys(row);
          rows.push(...(await run(`insert into ${table}(${keys}) values(${keys.map((_, i) => `$${i + 1}`)}) returning *`, Object.values(row).map(toParam))));
        }
      } else if (request.method === "PATCH") {
        const row = json();
        const set = Object.keys(row).map((key, i) => `${key} = $${params.length + i + 1}`);
        rows = await run(`update ${table} set ${set}${clause} returning *`, [...params, ...Object.values(row).map(toParam)]);
      } else if (request.method === "DELETE") {
        rows = await run(`delete from ${table}${clause} returning *`, params);
      } else {
        rows = await run(`select * from ${table}${clause}${order}${page}`, params);
      }
      const total = request.method === "GET" || request.method === "HEAD" ? (await run(`select count(*)::int as n from ${table}${clause}`, params))[0].n : rows.length;
      rows = JSON.parse(JSON.stringify(rows)).map((row) => {
        for (const key of ["start_date", "end_date"]) if (row[key]) row[key] = row[key].slice(0, 10);
        return row;
      });
      const single = String(request.headers.accept ?? "").includes("pgrst.object");
      if (single && rows.length !== 1) return send(406, { code: "PGRST116", message: "not one row", details: `Results contain ${rows.length} rows` });
      return send(200, single ? rows[0] : rows, { "content-range": `0-${rows.length}/${total}` });
    } catch (error) {
      return send(400, { code: error.code ?? "TEST", message: error.message });
    }
  };

  // One at a time: the database has a single connection, and roles are per connection.
  let chain = Promise.resolve();
  const server = http.createServer((request, response) => {
    chain = chain.then(() => handle(request, response)).catch(console.error);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  Object.assign(process.env, {
    NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
    NEXT_PUBLIC_SUPABASE_URL: base,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "public-test",
    SUPABASE_SECRET_KEY: "secret-test",
    RATE_LIMIT_SALT: "test-salt-test-salt",
    STRIPE_SECRET_KEY: "sk_test_local",
    STRIPE_WEBHOOK_SECRET: "whsec_test",
    CRON_SECRET: "cron-test",
    OPENAI_API_KEY: "test",
    RESEND_API_KEY: "test",
    EMAIL_FROM: "IMTA <test@example.test>",
    WHATSAPP_ACCESS_TOKEN: "test",
    WHATSAPP_PHONE_NUMBER_ID: "1",
    WHATSAPP_APP_SECRET: "app-secret",
    WHATSAPP_WEBHOOK_VERIFY_TOKEN: "verify-me",
  });

  const realFetch = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const target = String(input?.url ?? input);
    if (target.startsWith("https://api.resend.com")) return realFetch(`${base}/resend`, init);
    if (target.startsWith("https://api.openai.com/")) return realFetch(`${base}/openai/${target.slice("https://api.openai.com/".length)}`, init);
    if (target.startsWith("https://graph.facebook.com")) return realFetch(`${base}/whatsapp`, init);
    if (!target.startsWith(base) && !target.startsWith("data:")) throw new Error(`a test tried to reach ${target}`);
    return realFetch(input, init);
  };
  const realRequest = https.request;
  https.request = (options, ...rest) =>
    options?.host === "api.stripe.com"
      ? http.request({ ...options, protocol: "http:", host: "127.0.0.1", hostname: "127.0.0.1", port: server.address().port, agent: undefined, path: `/stripe${options.path}` }, ...rest)
      : realRequest(options, ...rest);

  return {
    db,
    state,
    sql: async (query, params) => (await db.query(query, params)).rows,
    close: async () => {
      server.closeAllConnections();
      server.close();
      await db.close();
    },
  };
}
