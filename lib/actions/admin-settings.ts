"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { getStaff, type Staff } from "@/lib/admin/auth";
import { logStaffAction } from "@/lib/admin/review";
import { accountForm, codeForm, firstIssue, generalForm, linksForm, programForm, sessionForm, staffForm } from "@/lib/admin/settings-schema";
import { createAdminClient } from "@/lib/supabase/admin";

export type FormState = { ok: boolean; message: string } | null;
type Saved = { error: { code?: string; message: string } | null };

/** Switches carry no form data worth validating beyond what they look up. */
const anyForm = z.looseObject({});
const UUID = /^[0-9a-f-]{36}$/;

/** Admin only: validates, saves, logs who did it, and refreshes the public pages. */
async function save<T>(
  schema: z.ZodType<T>,
  form: FormData,
  action: string,
  write: (data: T, staff: Staff) => Promise<{ result: Saved; detail: string } | { refuse: string }>,
): Promise<FormState> {
  const staff = await getStaff();
  if (staff?.role !== "admin") return { ok: false, message: "Only an Admin can change settings. Please sign in again." };
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error) };
  try {
    const outcome = await write(parsed.data, staff);
    if ("refuse" in outcome) return { ok: false, message: outcome.refuse };
    const { error } = outcome.result;
    if (error?.code === "23505") return { ok: false, message: "That already exists." };
    if (error) throw new Error(error.message);
    await logStaffAction(staff.email, action, outcome.detail);
    updateTag("programs");
    updateTag("cohorts");
    refresh();
    return { ok: true, message: "Saved." };
  } catch (error) {
    console.error(`[admin] ${action} failed:`, error instanceof Error ? error.message : error);
    return { ok: false, message: "That couldn't be saved. Please try again." };
  }
}

const idOf = (form: FormData) => {
  const id = String(form.get("id") ?? "");
  return UUID.test(id) ? id : null;
};

export async function saveProgram(_: FormState, form: FormData): Promise<FormState> {
  return save(programForm, form, "Saved a program", async (data) => {
    const id = idOf(form);
    if (!id) return { refuse: "Unknown program." };
    return { result: await createAdminClient().from("programs").update(data).eq("id", id), detail: JSON.stringify(data) };
  });
}

/** Copies a program as its next cohort. It is not the current one until "Make current". */
export async function addCohort(_: FormState, form: FormData): Promise<FormState> {
  return save(programForm, form, "Added a cohort", async (data) => {
    const id = idOf(form);
    const admin = createAdminClient();
    const { data: base } = id ? await admin.from("programs").select("slug").eq("id", id).maybeSingle() : { data: null };
    if (!base) return { refuse: "Unknown program." };
    const { data: last } = await admin.from("programs").select("cohort").eq("slug", base.slug).order("cohort", { ascending: false }).limit(1).single();
    const cohort = (last?.cohort ?? 0) + 1;
    return {
      result: await admin.from("programs").insert({ ...data, slug: base.slug, cohort, is_current: false }),
      detail: `${base.slug} cohort ${cohort}`,
    };
  });
}

export async function makeCurrent(_: FormState, form: FormData): Promise<FormState> {
  return save(anyForm, form, "Made a cohort current", async () => {
    const id = idOf(form);
    const admin = createAdminClient();
    const { data: program } = id ? await admin.from("programs").select("slug, cohort").eq("id", id).maybeSingle() : { data: null };
    if (!id || !program) return { refuse: "Unknown program." };
    const { error } = await admin.from("programs").update({ is_current: false }).eq("slug", program.slug).eq("is_current", true);
    if (error) throw new Error(error.message);
    return { result: await admin.from("programs").update({ is_current: true }).eq("id", id), detail: `${program.slug} cohort ${program.cohort}` };
  });
}

export async function saveAccount(_: FormState, form: FormData): Promise<FormState> {
  return save(accountForm, form, "Saved a payment account", async (data) => {
    const id = idOf(form);
    const table = createAdminClient().from("payment_accounts");
    return {
      result: id ? await table.update(data).eq("id", id) : await table.insert(data),
      detail: `${data.method}, ${data.account_title}, ends ${data.account_number.slice(-4)}, ${data.is_active ? "active" : "hidden"}`,
    };
  });
}

async function writeSettings(values: Record<string, string | number | boolean | null | string[] | Record<string, Record<string, string | null>>>): Promise<Saved> {
  const admin = createAdminClient();
  for (const [key, value] of Object.entries(values)) {
    const { error } = await admin.from("site_settings").update({ value }).eq("key", key);
    if (error) return { error };
  }
  return { error: null };
}

export async function saveLinks(_: FormState, form: FormData): Promise<FormState> {
  return save(linksForm, form, "Saved the class links", async (data) => ({
    result: await writeSettings({
      program_links: {
        professionals: { zoom: data.professionals_zoom, community: data.professionals_community },
        students: { zoom: data.students_zoom, community: data.students_community },
      },
      setup_checklist: data.setup_checklist,
    }),
    detail: "Links and setup checklist",
  }));
}

export async function saveGeneral(_: FormState, form: FormData): Promise<FormState> {
  return save(generalForm, form, "Saved general settings", async (data) => ({
    result: await writeSettings(data),
    detail: JSON.stringify(data),
  }));
}

export async function saveCode(_: FormState, form: FormData): Promise<FormState> {
  return save(codeForm, form, "Added a code", async (data) => ({ result: await createAdminClient().from("discount_codes").insert(data), detail: data.code }));
}

/** On/off switches and deletes: the form sends what to change. */
export async function toggle(_: FormState, form: FormData): Promise<FormState> {
  return save(anyForm, form, "Changed a switch", async (_data, staff) => {
    const admin = createAdminClient();
    const key = String(form.get("key") ?? "");
    const on = form.get("on") === "true";
    switch (form.get("kind")) {
      case "code":
        return { result: await admin.from("discount_codes").update({ is_active: on }).eq("code", key), detail: `Code ${key} ${on ? "on" : "off"}` };
      case "staff":
        if (key === staff.email) return { refuse: "You can't remove yourself." };
        return { result: await admin.from("staff_members").update({ is_active: on }).eq("email", key), detail: `${key} ${on ? "added back" : "removed"}` };
      case "session":
        if (!UUID.test(key)) return { refuse: "Unknown session." };
        return { result: await admin.from("sessions").delete().eq("id", key), detail: `Deleted session ${key}` };
      default:
        return { refuse: "Unknown switch." };
    }
  });
}

export async function saveSession(_: FormState, form: FormData): Promise<FormState> {
  return save(sessionForm, form, "Added a session", async (data) => ({
    result: await createAdminClient().from("sessions").insert(data),
    detail: `${data.type} ${data.number}: ${data.title}, ${data.starts_at}`,
  }));
}

export async function saveStaff(_: FormState, form: FormData): Promise<FormState> {
  return save(staffForm, form, "Added a staff member", async (data, staff) => {
    if (data.email === staff.email && data.role !== "admin") return { refuse: "You can't lower your own role." };
    return {
      result: await createAdminClient().from("staff_members").upsert({ ...data, is_active: true }, { onConflict: "email" }),
      detail: `${data.email} as ${data.role}`,
    };
  });
}
