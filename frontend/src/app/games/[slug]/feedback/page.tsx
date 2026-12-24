import { AlertTriangle, RotateCcw } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { GameFeedbackHub } from "@/components/community/GameFeedbackHub";
import { fetchFeedbackPageState } from "@/lib/public-server";

export const metadata: Metadata = {
  title: "Masukan Konten & Pelaporan — IGRS",
  description:
    "Kirimkan masukan ketidaksesuaian indikator konten IGRS atau laporkan pelanggaran komunitas pada game terbit.",
};

async function GameFeedbackContent({
  paramsPromise,
  searchParamsPromise,
}: {
  paramsPromise: Promise<{ slug: string }>;
  searchParamsPromise: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug }, rawSearchParams] = await Promise.all([
    paramsPromise,
    searchParamsPromise,
  ]);
  const state = await fetchFeedbackPageState(slug, rawSearchParams);

  if (state.status === "not_found") {
    notFound();
  }

  if (state.status === "unauthenticated") {
    redirect(`/login?redirect=${encodeURIComponent(state.redirectTo)}`);
  }

  if (state.status === "invalid") {
    redirect(
      `/api/auth/session-clear?redirect=${encodeURIComponent(state.redirectTo)}&reason=${state.reason}`,
    );
  }

  if (state.status === "unavailable") {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
        <div
          role="alert"
          className="flex flex-col items-center gap-4 rounded-2xl border border-state-danger/30 bg-surface p-8 text-center shadow-xs"
        >
          <AlertTriangle
            className="h-9 w-9 text-state-danger"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-ink">
              Halaman Tidak Dapat Dimuat
            </h1>
            <p className="text-sm text-ink-secondary">{state.message}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href={state.canonicalTarget}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Muat Ulang</span>
            </a>
            <Link
              href={`/games/${encodeURIComponent(slug)}`}
              className="inline-flex min-h-11 items-center rounded-lg border border-border-default bg-surface px-4 text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10"
            >
              Kembali ke Game
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <GameFeedbackHub
        game={state.context.game}
        initialContext={state.context}
        initialTab={state.initialTab}
        initialTargetType={state.initialTargetType}
        initialRatingId={state.initialRatingId}
      />
    </div>
  );
}

export default function GameFeedbackPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-4xl space-y-5 px-4 py-8 sm:px-6 lg:px-8">
          <div className="h-28 animate-pulse rounded-2xl bg-subtle" />
          <div className="h-12 animate-pulse rounded-xl bg-subtle" />
          <div className="h-80 animate-pulse rounded-2xl bg-subtle" />
        </div>
      }
    >
      <GameFeedbackContent
        paramsPromise={params}
        searchParamsPromise={searchParams}
      />
    </Suspense>
  );
}
