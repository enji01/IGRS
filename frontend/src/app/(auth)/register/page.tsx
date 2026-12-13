import Link from "next/link";
import { RegisterForm } from "@/components/auth/RegisterForm";

export default function RegisterPage() {
  return (
    <div className="mx-auto flex max-w-lg flex-col px-4 py-10 sm:py-14">
      <div className="space-y-6 rounded-2xl border border-border-default bg-surface p-6 shadow-xs sm:p-8">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Daftar Akun IGRS
          </h1>
          <p className="text-sm text-ink-secondary">
            Buat akun baru untuk mengelola profil, mengajukan verifikasi developer, atau
            berpartisipasi dalam ekosistem IGRS.
          </p>
        </div>

        <RegisterForm />

        <div className="border-t border-border-default pt-4 text-center text-sm text-ink-secondary">
          Sudah memiliki akun?{" "}
          <Link
            href="/login"
            className="rounded-sm font-semibold text-brand-primary hover:text-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            Masuk di sini
          </Link>
        </div>
      </div>
    </div>
  );
}
