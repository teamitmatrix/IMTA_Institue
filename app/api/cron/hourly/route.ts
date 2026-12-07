import { createHash, timingSafeEqual } from "node:crypto";
import { isSupabaseAdminConfigured } from "@/lib/env/server";
import { runHourlyJob } from "@/lib/payments/hourly";

export const maxDuration = 300;

/** Called every hour by .github/workflows/hourly-job.yml with `Authorization: Bearer $CRON_SECRET`. */
export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret || !isSupabaseAdminConfigured()) return new Response("Not configured", { status: 503 });
  const hash = (text: string) => createHash("sha256").update(text).digest();
  if (!timingSafeEqual(hash(request.headers.get("authorization") ?? ""), hash(`Bearer ${secret}`))) {
    return new Response("Unauthorized", { status: 401 });
  }
  const result = await runHourlyJob(new Date());
  return Response.json(result, { status: Object.values(result).includes(null) ? 500 : 200 });
}
