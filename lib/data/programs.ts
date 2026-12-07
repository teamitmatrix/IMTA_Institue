import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { defaultPrograms } from "@/data/programs";
import type { Program, ProgramSlug } from "@/types/enrollment";
import { isSupabaseConfigured } from "@/lib/env/public";
import { createPublicClient } from "@/lib/supabase/public";
import { parseProgramRow } from "@/lib/enrollment/parse";

export const PROGRAMS_CACHE_TAG = "programs";

/** Current programs straight from the database, or null if they can't be read. */
async function fetchPrograms(): Promise<Program[] | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const { data, error } = await createPublicClient()
      .from("programs")
      .select("id, slug, name, start_date, schedule_text, seat_limit, scholarship_limit, prices, early_bird_ends_at, is_open")
      .eq("is_current", true);
    // PGRST205 = table not found: the enrolment migrations aren't applied to this
    // database yet. Expected before rollout, so warn instead of raising an error.
    if (error?.code === "PGRST205") {
      console.warn("[programs] table missing, using data/programs.ts. Apply supabase/migrations/20261123*.sql.");
      return null;
    }
    if (error) {
      console.error("[programs] read failed:", error.message);
      return null;
    }
    return (data ?? []).map(parseProgramRow).filter((program): program is Program => program !== null);
  } catch (error) {
    console.error("[programs] unexpected error:", error instanceof Error ? error.message : error);
    return null;
  }
}

/**
 * One program, uncached and with NO fallback. Use this whenever a price is
 * charged or saved: null means "try again later", never an outdated price.
 */
export async function readProgram(slug: ProgramSlug): Promise<Program | null> {
  return (await fetchPrograms())?.find((program) => program.slug === slug) ?? null;
}

/**
 * All programs for the public pages: cached, with data/programs.ts as a
 * fallback so a page never breaks. The Settings screen must call
 * updateTag("programs") after saving so new prices show at once.
 */
export async function getPrograms(): Promise<Record<ProgramSlug, Program>> {
  "use cache";
  cacheLife("hours");
  cacheTag(PROGRAMS_CACHE_TAG);

  const programs = { ...defaultPrograms };
  for (const program of (await fetchPrograms()) ?? []) programs[program.slug] = program;
  return programs;
}
