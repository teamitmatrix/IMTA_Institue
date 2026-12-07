import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { paymentMethods, type EnrollmentSettings } from "@/data/programs";
import { site } from "@/data/site";
import type { ApplicationStatus } from "@/types/enrollment";
import { readEnrollmentSettings } from "@/lib/data/enrollment-settings";
import { readPaymentPage, type PaymentPageData } from "@/lib/data/payment-page";
import { formatMoney } from "@/lib/enrollment/money";
import { CardPaymentButton, ProofUpload, StudentIdUpload } from "@/components/forms/payment-actions";
import { Container } from "@/components/ui/container";

/** Time for the AI check that runs after an upload. */
export const maxDuration = 120;

export const metadata: Metadata = {
  title: "Complete your payment",
  robots: { index: false, follow: false },
};

/** Thank-you and payment page. proxy.ts returns a real 404 for unknown tokens. */
export default function PayPage({ params }: PageProps<"/pay/[token]">) {
  return (
    <Container className="py-14 sm:py-20">
      <div className="mx-auto max-w-2xl">
        <Suspense fallback={<p className="text-ink-muted">Loading your application…</p>}>
          <Payment params={params} />
        </Suspense>
      </div>
    </Container>
  );
}

/** Shown instead of payment details once there is nothing to pay. */
const statusText: Partial<Record<ApplicationStatus, [title: string, text: string]>> = {
  payment_submitted: ["Payment received for review", "Thanks, we have your payment proof. We'll verify it within 12 hours."],
  needs_review: ["Payment received for review", "Thanks, we have your payment proof. We'll verify it within 12 hours."],
  paid: ["Payment received", "Your seat is being confirmed."],
  confirmed: ["Your seat is confirmed", "Your class links and schedule are in the confirmation we sent you."],
  waitlisted: ["You're on the waitlist", "This program is full right now. Please don't send a payment yet. We'll contact you if a seat opens."],
  rejected: ["We couldn't confirm this application", "If you think this is a mistake, please email us."],
  cancelled: ["This application was cancelled", "Please email us if you have a question."],
  refunded: ["This application was refunded", "Please email us if you have a question."],
};

async function Payment({ params }: { params: Promise<{ token: string }> }) {
  // Always live: a payment status must never be prerendered or cached.
  await connection();
  const { token } = await params;
  const [data, settings] = await Promise.all([readPaymentPage(token), readEnrollmentSettings()]);
  if (!data) notFound();

  const done = statusText[data.status];
  return (
    <>
      <p className="text-sm font-semibold uppercase tracking-widest text-brand">{data.programName}</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
        {done ? done[0] : (openTitle[data.status] ?? "Thank you. Now complete your payment.")}
      </h1>
      <p className="mt-3 text-lg text-ink-muted">
        {done ? done[1] : openText(data.status, settings)}
      </p>

      <dl className="mt-8 divide-y divide-line rounded-2xl border border-line bg-surface px-6 shadow-card">
        <Row label="Reference" value={data.publicRef} />
        {done ? null : <Row label="Amount" value={formatMoney(data.currency, data.amount)} />}
        {done ? null : <Row label="Payment method" value={methodLabel(data)} />}
      </dl>

      {done ? null : <Instructions data={data} token={token} />}
      {data.canResendStudentId ? <StudentIdUpload token={token} /> : null}

      <p className="mt-8 text-sm text-ink-muted">
        Questions? Email{" "}
        <a href={`mailto:${site.contactEmail}`} className="font-semibold text-brand underline underline-offset-4">
          {site.contactEmail}
        </a>{" "}
        with your reference.
      </p>
    </>
  );
}

function methodLabel({ method }: PaymentPageData): string {
  return [...paymentMethods.PK, ...paymentMethods.INTL].find((m) => m.value === method)?.label ?? method;
}

const openTitle: Partial<Record<ApplicationStatus, string>> = {
  expired: "Your seat hold has ended",
  info_requested: "We need one more thing",
};

function openText(status: ApplicationStatus, settings: EnrollmentSettings): string {
  if (status === "expired") return "You can still pay below. We'll confirm your seat if one is available.";
  if (status === "info_requested") return "Please check the message we sent, then upload the file again below.";
  return `We hold your seat for ${settings.paymentExpiryHours} hours and send you two reminders before the hold ends.`;
}

function Instructions({ data, token }: { data: PaymentPageData; token: string }) {
  if (data.method === "stripe") {
    return <CardPaymentButton token={token} label={`Pay ${formatMoney(data.currency, data.amount)} by card`} />;
  }
  if (data.accounts.length === 0) {
    return (
      <>
        <p className="mt-6 leading-relaxed text-ink-muted">
          We&apos;ll send you the account details. Please don&apos;t pay to any account that isn&apos;t shown here or sent by us.
        </p>
        <ProofUpload token={token} />
      </>
    );
  }
  return (
    <>
      <section aria-labelledby="account-title" className="mt-8">
        <h2 id="account-title" className="text-xl font-semibold text-ink">
          Send your payment to
        </h2>
        {data.accounts.map((account) => (
          <div key={account.number} className="mt-4 rounded-2xl border border-line bg-surface px-6 shadow-card">
            <dl className="divide-y divide-line">
              {account.bankName ? <Row label="Bank" value={account.bankName} /> : null}
              <Row label="Account title" value={account.title} />
              <Row label={data.method === "bank" ? "IBAN / account" : "Number"} value={account.number} />
            </dl>
            {account.instructions ? <p className="border-t border-line py-4 text-sm text-ink-muted">{account.instructions}</p> : null}
          </div>
        ))}
        <p className="mt-4 leading-relaxed text-ink-muted">
          Use <strong className="text-ink">{data.publicRef}</strong> as the payment reference and keep a screenshot of the payment.
        </p>
      </section>
      <ProofUpload token={token} />
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-4">
      <dt className="text-sm text-ink-subtle">{label}</dt>
      <dd className="break-all font-semibold text-ink">{value}</dd>
    </div>
  );
}
