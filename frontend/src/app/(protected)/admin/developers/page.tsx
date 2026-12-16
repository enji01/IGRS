import { ArrowLeft, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AdminDeveloperQueuePanel } from "@/components/admin/AdminDeveloperQueuePanel";
import { AdminNavTabs } from "@/components/admin/AdminNavTabs";
import { FormAlert } from "@/components/ui/FormAlert";
import { fetchAdminDeveloperQueuePageState } from "@/lib/developer-server";

async function AdminDevelopersGate() {
  const result = await fetchAdminDeveloperQueuePageState();

  if (result.status === "unauthenticated") {
    redirect("/login?redirect=/admin/developers");
  }

  if (result.status === "invalid") {
    redirect(
      `/api/auth/session-clear?redirect=${encodeURIComponent("/admin/developers")}&reason=${result.reason}`,
    );
  }

  if (result.status === "forbidden") {
    return (
      <section className="space-y-4 rounded-xl border border-border-default bg-surface p-6 shadow-xs">
        <div className="flex items-center gap-2.5 text-state-danger">
          <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
          <h2 className="text-lg font-semibold">403 — Akses Terbatas</h2>
        </div>
        <FormAlert
          variant="danger"
          message="Halaman antrean verifikasi studio hanya dapat diakses oleh Administrator terotorisasi."
        />
        <div>
          <Link
            href="/dashboard"
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            Kembali ke Dashboard
          </Link>
        </div>
      </section>
    );
  }

  if (result.status === "error") {
    return (
      <section className="space-y-4 rounded-xl border border-border-default bg-surface p-6 shadow-xs">
        <FormAlert
          variant="danger"
          title="Gagal Memuat Antrean Admin"
          message={result.message}
        />
        <div>
          <a
            href="/admin/developers"
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            Muat Ulang Halaman
          </a>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <AdminNavTabs active="developers" />
      <AdminDeveloperQueuePanel
        initialQueue={result.queue}
        currentAdminId={result.currentAdminId}
      />
    </div>
  );
}

export default function AdminDevelopersPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Antrean Verifikasi Studio Developer
          </h1>
          <p className="text-sm text-ink-secondary">
            Tinjau profil studio game yang mendaftar, verifikasi kelayakan, dan
            aktifkan izin pengajuan secara akuntabel.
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
          <div className="space-y-4">
            <div className="h-28 animate-pulse rounded-xl border border-border-default bg-surface" />
            <div className="h-36 animate-pulse rounded-xl border border-border-default bg-surface" />
            <div className="h-36 animate-pulse rounded-xl border border-border-default bg-surface" />
          </div>
        }
      >
        <AdminDevelopersGate />
      </Suspense>
    </div>
  );
}
