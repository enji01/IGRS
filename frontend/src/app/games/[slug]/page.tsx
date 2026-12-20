import { AlertTriangle, RotateCcw } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { GameDetailView } from "@/components/public/GameDetailView";
import { fetchPublicGameDetailPageState } from "@/lib/public-server";

export const metadata: Metadata = {
  title: "Detail Game Publik IGRS",
  description:
    "Informasi klasifikasi usia resmi IGRS, indikator konten, tangkapan layar, serta penilaian dan ulasan komunitas.",
};

async function GameDetailContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ slug: string }>;
}) {
  const { slug } = await paramsPromise;
  const state = await fetchPublicGameDetailPageState(slug);

  if (state.status === "not_found") {
    notFound();
  }

  if (state.status === "unavailable") {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
        <div
          role="alert"
          className="flex flex-col items-center gap-4 rounded-2xl border border-state-danger/30 bg-surface p-8 text-center shadow-xs"
        >
          <AlertTriangle className="h-9 w-9 text-state-danger" aria-hidden="true" />
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-ink">
              Detail Game Tidak Dapat Dimuat
            </h1>
            <p className="text-sm text-ink-secondary">{state.message}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={`/games/${encodeURIComponent(slug)}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white sm:min-h-10"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Muat Ulang
            </Link>
            <Link
              href="/games"
              className="inline-flex min-h-11 items-center rounded-lg border border-border-default bg-surface px-4 text-sm font-semibold text-ink sm:min-h-10"
            >
              Kembali ke Katalog
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <GameDetailView
      game={state.game}
      initialReviews={state.reviews}
      initialRatingState={state.ratingState}
    />
  );
}

export default function PublicGameDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
          <div className="h-6 w-48 animate-pulse rounded bg-subtle" />
          <div className="h-72 w-full animate-pulse rounded-2xl bg-subtle" />
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="h-80 animate-pulse rounded-2xl bg-subtle lg:col-span-7" />
            <div className="h-80 animate-pulse rounded-2xl bg-subtle lg:col-span-5" />
          </div>
        </div>
      }
    >
      <GameDetailContent paramsPromise={params} />
    </Suspense>
  );
}
