import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";

export default function ForgotPasswordPage() {
  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-10 sm:py-14">
      <div className="space-y-6 rounded-2xl border border-border-default bg-surface p-6 shadow-xs sm:p-8">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Lupa Password
          </h1>
          <p className="text-sm text-ink-secondary">
            Masukkan alamat email terdaftar Anda untuk menerima tautan pengaturan ulang password.
          </p>
        </div>

        <ForgotPasswordForm />
      </div>
    </div>
  );
}
