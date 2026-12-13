import { Suspense } from "react";
import { VerifyEmailClient } from "@/components/auth/VerifyEmailClient";

export default function VerifyEmailPage() {
  return (
    <div className="mx-auto flex max-w-lg flex-col px-4 py-10 sm:py-14">
      <div className="space-y-6 rounded-2xl border border-border-default bg-surface p-6 shadow-xs sm:p-8">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Verifikasi Email Akun
          </h1>
          <p className="text-sm text-ink-secondary">
            Sistem sedang memvalidasi tautan verifikasi bertanda tangan digital dari email Anda.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="h-28 animate-pulse rounded-xl border border-border-default bg-subtle" />
          }
        >
          <VerifyEmailClient />
        </Suspense>
      </div>
    </div>
  );
}
