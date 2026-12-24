import { ArrowLeft, ClipboardList, ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { EvaluatorContentFeedbackPanel } from "@/components/evaluator/EvaluatorContentFeedbackPanel";
import { FormAlert } from "@/components/ui/FormAlert";
import { fetchEvaluatorContentFeedbacksPageState } from "@/lib/evaluator-server";

export const metadata: Metadata = {
  title: "Tindak Lanjut Masukan Konten — Evaluator IGRS",
  description:
    "Tinjau dan tindak lanjuti masukan ketidaksesuaian indikator konten IGRS dari pemain.",
};

async function EvaluatorFeedbackGate({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<Record<string, string | string[] | undefined>>;
}) {
  const rawSearchParams = await searchParamsPromise;
  const result = await fetchEvaluatorContentFeedbacksPageState(rawSearchParams);

  if (result.status === "unauthenticated") {
    redirect("/login?redirect=/evaluator");
  }

  if (result.status === "invalid") {
    redirect(
      `/api/auth/session-clear?redirect=${encodeURIComponent("/evaluator")}&reason=${result.reason}`,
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
            "Halaman ini hanya dapat diakses oleh Evaluator terotorisasi."
          }
        />
        <div>
          <Link
            href="/dashboard"
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10"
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
          title="Gagal Memuat Daftar Masukan Konten"
          message={result.message}
        />
        <div>
          <Link
            href="/evaluator"
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10"
          >
            Muat Ulang Halaman
          </Link>
        </div>
      </section>
    );
  }

  return (
    <EvaluatorContentFeedbackPanel
      initialFeedbacks={result.feedbacks}
      initialStatus={result.initialStatus}
    />
  );
}

export default function EvaluatorFeedbackPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Tindak Lanjut Masukan Konten IGRS
          </h1>
          <p className="text-sm text-ink-secondary">
            Evaluasi masukan komunitas terkait kelengkapan indikator konten atau kesesuaian batas usia pada game yang sudah terbit.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/evaluator/queue"
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-border-default bg-surface px-3.5 text-sm font-medium text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10"
          >
            <ClipboardList className="h-4 w-4" aria-hidden="true" />
            <span>Antrean Evaluasi</span>
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-border-default bg-surface px-3.5 text-sm font-medium text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Dashboard</span>
          </Link>
        </div>
      </div>

      <Suspense
        fallback={
          <div className="space-y-4">
            <div className="h-20 animate-pulse rounded-xl bg-subtle" />
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="h-72 animate-pulse rounded-xl bg-subtle lg:col-span-5" />
              <div className="h-72 animate-pulse rounded-xl bg-subtle lg:col-span-7" />
            </div>
          </div>
        }
      >
        <EvaluatorFeedbackGate searchParamsPromise={searchParams} />
      </Suspense>
    </div>
  );
}
