import { Suspense } from "react";
import { LoginForm } from "@/components/admin/login-form";
import { Logo } from "@/components/layout/logo";

export const metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh place-items-center bg-navy px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Logo inverted preload />
        </div>
        <div className="rounded-card border border-line bg-surface p-6 shadow-lift sm:p-8">
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Staff sign in</h1>
          <p className="mb-6 mt-1 text-sm text-ink-muted">For IMTA admissions and teaching staff.</p>
          {/* The form reads ?error= from the URL. */}
          <Suspense>
            <LoginForm />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
