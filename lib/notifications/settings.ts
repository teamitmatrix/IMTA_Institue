import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

async function readSetting(key: string): Promise<unknown> {
  const { data, error } = await createAdminClient().from("site_settings").select("value").eq("key", key).maybeSingle();
  if (error) throw new Error(`setting ${key} could not be read: ${error.message}`);
  return data?.value ?? null;
}

export async function readTextSetting(key: string): Promise<string | null> {
  const value = await readSetting(key);
  return typeof value === "string" && value ? value : null;
}

export async function readListSetting(key: string): Promise<string[]> {
  const value = await readSetting(key);
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

export async function readFlagSetting(key: string): Promise<boolean> {
  return (await readSetting(key)) === true;
}
