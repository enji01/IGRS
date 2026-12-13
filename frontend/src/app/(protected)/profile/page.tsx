import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ProfileDetailsForm } from "@/components/profile/ProfileDetailsForm";
import { UpdatePasswordForm } from "@/components/profile/UpdatePasswordForm";
import { FormAlert } from "@/components/ui/FormAlert";
import { getCurrentUserSession } from "@/lib/session";

async function ProfileGate() {
  const session = await getCurrentUserSession();

  if (session.status === "unauthenticated") {
    redirect("/login?redirect=/profile");
  }

  if (session.status === "invalid") {
    redirect(
      `/api/auth/session-clear?redirect=${encodeURIComponent("/profile")}&reason=${session.reason}`,
    );
  }

  if (session.status === "error") {
    return (
      <div className="space-y-4 rounded-2xl border border-border-default bg-surface p-6 shadow-xs">
        <FormAlert
          variant="danger"
          title="Gagal Memuat Profil Pengguna"
          message="Terjadi gangguan sementara saat menghubungi layanan akun. Sesi Anda tetap dipertahankan."
        />
        <div className="flex flex-wrap gap-3">
          <a
            href="/profile"
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            Muat Ulang Halaman
          </a>
          <Link
            href="/dashboard"
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg border border-border-default bg-surface px-4 text-sm font-medium text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            Kembali ke Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ProfileDetailsForm initialUser={session.user} />
      <UpdatePasswordForm />
    </div>
  );
}

export default function ProfilePage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Profil &amp; Keamanan Akun
          </h1>
          <p className="text-sm text-ink-secondary">
            Perbarui nama tampilan, foto profil publik, atau ubah password akun Anda.
          </p>
        </div>

        <Link
          href="/dashboard"
          className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 self-start rounded-lg border border-border-default bg-surface px-3.5 text-sm font-medium text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Dashboard</span>
        </Link>
      </div>

      <Suspense
        fallback={
          <div className="space-y-6">
            <div className="h-72 animate-pulse rounded-xl border border-border-default bg-surface" />
            <div className="h-64 animate-pulse rounded-xl border border-border-default bg-surface" />
          </div>
        }
      >
        <ProfileGate />
      </Suspense>
    </div>
  );
}
