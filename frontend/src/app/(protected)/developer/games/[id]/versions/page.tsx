import { ArrowLeft, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { GameVersionManagerPanel } from "@/components/developer/submission/GameVersionManagerPanel";
import { FormAlert } from "@/components/ui/FormAlert";
import { fetchDeveloperGameDetailPageState } from "@/lib/developer-server";

async function GameVersionsGate({
  paramsPromise,
}: {
  paramsPromise: Promise<{ id: string }>;
}) {
  const { id } = await paramsPromise;
  const result = await fetchDeveloperGameDetailPageState(id);

  if (result.status === "unauthenticated") {
    redirect(`/login?redirect=/developer/games/${id}/versions`);
  }

  if (result.status === "invalid") {
    redirect(
      `/api/auth/session-clear?redirect=${encodeURIComponent(`/developer/games/${id}/versions`)}&reason=${result.reason}`,
    );
  }

  if (result.status === "no_profile") {
    return (
      <section className="space-y-4 rounded-xl border border-border-default bg-surface p-6 shadow-xs">
        <FormAlert
          variant="info"
          title="Profil Studio Belum Terdaftar"
          message="Daftarkan profil studio developer terlebih dahulu sebelum mengelola versi dan rilis game."
        />
        <Link
          href="/developer/register"
          className="inline-flex min-h-11 sm:min-h-10 items-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover"
        >
          Daftarkan Studio
        </Link>
      </section>
    );
  }

  if (result.status === "archived") {
    return (
      <section className="rounded-xl border border-border-default bg-surface p-6 shadow-xs">
        <FormAlert
          variant="warning"
          title="Profil Studio Diarsipkan"
          message={result.message}
        />
      </section>
    );
  }

  if (result.status === "forbidden") {
    return (
      <section className="space-y-4 rounded-xl border border-border-default bg-surface p-6 shadow-xs">
        <div className="flex items-center gap-2 text-state-danger">
          <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
          <h2 className="text-lg font-semibold">403 — Akses Game Ditolak</h2>
        </div>
        <FormAlert variant="danger" message={result.message} />
        <Link
          href="/developer/games"
          className="inline-flex min-h-11 sm:min-h-10 items-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover"
        >
          Kembali ke Daftar Game
        </Link>
      </section>
    );
  }

  if (result.status === "not_found") {
    return (
      <section className="space-y-4 rounded-xl border border-border-default bg-surface p-6 shadow-xs">
        <FormAlert
          variant="danger"
          title="Game Tidak Ditemukan"
          message="Game yang Anda cari tidak tersedia atau telah dihapus."
        />
        <Link
          href="/developer/games"
          className="inline-flex min-h-11 sm:min-h-10 items-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover"
        >
          Kembali ke Daftar Game
        </Link>
      </section>
    );
  }

  if (result.status === "error") {
    return (
      <section className="space-y-4 rounded-xl border border-border-default bg-surface p-6 shadow-xs">
        <FormAlert
          variant="danger"
          title="Gagal Memuat Versi Game"
          message={result.message}
        />
        <Link
          href="/developer/games"
          className="inline-flex min-h-11 sm:min-h-10 items-center rounded-lg border border-border-default bg-surface px-4 text-sm font-semibold text-ink hover:bg-subtle"
        >
          Kembali ke Daftar Game
        </Link>
      </section>
    );
  }

  return (
    <GameVersionManagerPanel
      key={result.game.id}
      initialGame={result.game}
      isVerifiedDeveloper={result.isVerifiedDeveloper}
    />
  );
}

export default function DeveloperGameVersionsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Manajemen Versi &amp; Publikasi Game
          </h1>
          <p className="text-sm text-ink-secondary">
            Kelola riwayat versi, ajukan perbaikan revisi, dan atur status tayang Unreleased vs Released.
          </p>
        </div>

        <Link
          href="/developer/games"
          className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 self-start rounded-lg border border-border-default bg-surface px-3.5 text-sm font-medium text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Daftar Game</span>
        </Link>
      </div>

      <Suspense
        fallback={
          <div className="space-y-4">
            <div className="h-36 animate-pulse rounded-xl border border-border-default bg-surface" />
            <div className="h-48 animate-pulse rounded-xl border border-border-default bg-surface" />
          </div>
        }
      >
        <GameVersionsGate paramsPromise={params} />
      </Suspense>
    </div>
  );
}
