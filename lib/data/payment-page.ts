import "server-only";
import type { ApplicationStatus, PaymentMethod } from "@/types/enrollment";
import { isSupabaseAdminConfigured } from "@/lib/env/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const PAY_TOKEN = /^[0-9a-f]{64}$/;

/**
 * What /pay/<token> shows. Deliberately no name, email, phone or scholarship
 * data: the duplicate rule can show this page to someone who only knows the
 * applicant's email.
 */
export interface PaymentPageData {
  publicRef: string;
  status: ApplicationStatus;
  programName: string;
  amount: number;
  currency: string;
  method: PaymentMethod;
  /** Staff asked for something more, and this student proved their status with an ID card. */
  canResendStudentId: boolean;
  accounts: { title: string; number: string; bankName: string | null; instructions: string | null }[];
}

/** null = no such application. Throws when the database can't be read. */
export async function readPaymentPage(token: string): Promise<PaymentPageData | null> {
  if (!PAY_TOKEN.test(token) || !isSupabaseAdminConfigured()) return null;
  const admin = createAdminClient();

  const { data: application, error } = await admin
    .from("applications")
    .select("public_ref, status, program_id, price_amount, price_currency, payment_method, is_scholarship, student_proof_type")
    .eq("token", token)
    .maybeSingle();
  if (error) throw new Error(`payment page read failed: ${error.code}`);
  if (!application || application.is_scholarship) return null;

  const { data: program, error: programError } = await admin
    .from("programs")
    .select("name")
    .eq("id", application.program_id)
    .single();
  if (programError) throw new Error(`payment page program read failed: ${programError.code}`);

  const method = application.payment_method;
  let accounts: PaymentPageData["accounts"] = [];
  if (method === "bank" || method === "jazzcash" || method === "easypaisa") {
    const { data: rows, error: accountError } = await admin
      .from("payment_accounts")
      .select("account_title, account_number, bank_name, instructions")
      .eq("method", method)
      .eq("is_active", true);
    if (accountError) throw new Error(`payment accounts read failed: ${accountError.code}`);
    accounts = (rows ?? []).map((a) => ({
      title: a.account_title,
      number: a.account_number,
      bankName: a.bank_name,
      instructions: a.instructions,
    }));
  }

  return {
    publicRef: application.public_ref,
    status: application.status,
    programName: program.name,
    amount: Number(application.price_amount),
    currency: application.price_currency,
    method,
    canResendStudentId: application.status === "info_requested" && application.student_proof_type === "id_upload",
    accounts,
  };
}
