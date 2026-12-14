import { ArrowLeft, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { EvaluatorWorkbenchShell } from "@/components/evaluator/EvaluatorWorkbenchShell";
import { FormAlert } from "@/components/ui/FormAlert";
import { fetchEvaluatorWorkbenchState } from "@/lib/evaluator-server";

async function EvaluatorReviewGate({
  paramsPromise,
}: {
  paramsPromise: Promise<{ id: string }>;
}) {
  const { id } = await paramsPromise;
  const result = await fetchEvaluatorWorkbenchState(id);

  if (result.status === "unauthenticated") {
    redirect(`/login?redirect=${encodeURIComponent(`/evaluator/reviews/${id}`)}`);
  }

  if (result.status === "invalid") {
    redirect(
      `/api/auth/session-clear?redirect=${encodeURIComponent(`/evaluator/reviews/${id}`)}&reason=${result.reason}`,
    );
  }

  if (result.status === "forbidden") {
    return (
      <section className="space-y-4 rounded-xl border border-border-default bg-surface p-6 shadow-xs">
        <div className="flex items-center gap-2.5 text-state-danger">
          <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
          <h2 className="text-lg font-semibold">403 — Akses Workbench Ditolak</h2>
        </div>
        <FormAlert variant="danger" message={result.message} />
        <div className="flex flex-wrap gap-3">
          <Link
            href="/evaluator/queue"
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover"
          >
            Kembali ke Antrean Evaluasi
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg border border-border-default bg-surface px-4 text-sm font-medium text-ink hover:bg-subtle"
          >
            Dashboard
          </Link>
        </div>
      </section>
    );
  }

  if (result.status === "not_found") {
    return (
      <section className="space-y-4 rounded-xl border border-border-default bg-surface p-6 shadow-xs">
        <FormAlert
          variant="warning"
          title="Pengajuan Tidak Ditemukan"
          message={result.message}
        />
        <div>
          <Link
            href="/evaluator/queue"
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover"
          >
            Kembali ke Antrean Evaluasi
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
          title="Gagal Memuat Meja Kerja Evaluasi"
          message={result.message}
        />
        <div>
          <a
            href={`/evaluator/reviews/${id}`}
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover"
          >
            Muat Ulang Halaman
          </a>
        </div>
      </section>
    );
  }

  return (
    <EvaluatorWorkbenchShell
      initialBundle={result.bundle}
      currentUserId={result.currentUserId}
    />
  );
}

export default function EvaluatorReviewWorkbenchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Unified Split-Screen Review Workbench
          </h1>
          <p className="text-sm text-ink-secondary">
            Periksa aset privat, pemutar video manual, bukti AI Pre-Rating, dan tetapkan klasifikasi resmi IGRS.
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
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="h-96 animate-pulse rounded-xl border border-border-default bg-surface lg:col-span-7" />
            <div className="h-96 animate-pulse rounded-xl border border-border-default bg-surface lg:col-span-5" />
          </div>
        }
      >
        <EvaluatorReviewGate paramsPromise={params} />
      </Suspense>
    </div>
  );
}
