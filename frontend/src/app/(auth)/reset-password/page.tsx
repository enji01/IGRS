import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";

export default function ResetPasswordPage() {
  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-10 sm:py-14">
      <div className="space-y-6 rounded-2xl border border-border-default bg-surface p-6 shadow-xs sm:p-8">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Atur Ulang Password
          </h1>
          <p className="text-sm text-ink-secondary">
            Buat password baru yang kuat untuk mengamankan kembali akun IGRS Anda.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="space-y-4">
              <div className="h-10 animate-pulse rounded-lg bg-subtle" />
              <div className="h-10 animate-pulse rounded-lg bg-subtle" />
              <div className="h-10 animate-pulse rounded-lg bg-subtle" />
            </div>
          }
        >
          <ResetPasswordForm />
        </Suspense>
      </div>
    </div>
  );
}
