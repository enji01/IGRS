import { ArrowLeft, MessageSquareWarning, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { EvaluatorQueuePanel } from "@/components/evaluator/EvaluatorQueuePanel";
import { FormAlert } from "@/components/ui/FormAlert";
import { fetchEvaluatorQueuePageState } from "@/lib/evaluator-server";

async function EvaluatorQueueGate({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<Record<string, string | string[] | undefined>>;
}) {
  const rawSearchParams = await searchParamsPromise;
  const result = await fetchEvaluatorQueuePageState(rawSearchParams);

  if (result.status === "unauthenticated") {
    redirect("/login?redirect=/evaluator/queue");
  }

  if (result.status === "invalid") {
    redirect(
      `/api/auth/session-clear?redirect=${encodeURIComponent("/evaluator/queue")}&reason=${result.reason}`,
    );
  }

  if (result.status === "forbidden") {
    return (
      <section className="space-y-4 rounded-xl border border-border-default bg-surface p-6 shadow-xs">
        <div className="flex items-center gap-2.5 text-state-danger">
          <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
          <h2 className="text-lg font-semibold">403 — Akses Terbatas Evaluator</h2>
        </div>
        <FormAlert
          variant="danger"
          message={
            result.message ??
            "Halaman antrean evaluasi hanya dapat diakses oleh Evaluator terotorisasi."
          }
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
          title="Gagal Memuat Antrean Evaluator"
          message={result.message}
        />
        <div>
          <a
            href="/evaluator/queue"
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover"
          >
            Muat Ulang Halaman
          </a>
        </div>
      </section>
    );
  }

  return (
    <EvaluatorQueuePanel
      initialQueue={result.queue}
      initialFilters={result.filters}
    />
  );
}

export default function EvaluatorQueuePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Antrean Evaluasi Klasifikasi IGRS
          </h1>
          <p className="text-sm text-ink-secondary">
            Tinjau game yang dikirim studio secara berurutan, periksa bukti media privat dan AI Pre-Rating, lalu tetapkan keputusan klasifikasi usia resmi.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/evaluator"
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 rounded-lg border border-border-default bg-surface px-3.5 text-sm font-medium text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            <MessageSquareWarning className="h-4 w-4" aria-hidden="true" />
            <span>Masukan Konten</span>
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 rounded-lg border border-border-default bg-surface px-3.5 text-sm font-medium text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Dashboard</span>
          </Link>
        </div>
      </div>

      <Suspense
        fallback={
          <div className="space-y-4">
            <div className="h-24 animate-pulse rounded-xl border border-border-default bg-surface" />
            <div className="h-32 animate-pulse rounded-xl border border-border-default bg-surface" />
            <div className="h-32 animate-pulse rounded-xl border border-border-default bg-surface" />
          </div>
        }
      >
        <EvaluatorQueueGate searchParamsPromise={searchParams} />
      </Suspense>
    </div>
  );
}
