import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { RatingGuideView } from "@/components/public/RatingGuideView";
import { FormAlert } from "@/components/ui/FormAlert";
import { fetchPublicRatingGuideState } from "@/lib/public-server";

export const metadata: Metadata = {
  title: "Panduan Klasifikasi Usia IGRS",
  description:
    "Penjelasan lengkap 6 tingkatan usia IGRS (Permenkominfo No. 2/2024) dan indikator muatan konten beserta penafian simulasi akademik.",
};

async function RatingGuideContent() {
  const result = await fetchPublicRatingGuideState();

  if (result.status === "unavailable") {
    return (
      <section className="space-y-4 rounded-xl border border-border-default bg-surface p-6 shadow-xs">
        <FormAlert
          variant="warning"
          title="Panduan Sedang Tidak Tersedia"
          message={result.message}
        />
        <div>
          <Link
            href="/games"
            className="inline-flex min-h-10 items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover"
          >
            Buka Katalog Game Publik
          </Link>
        </div>
      </section>
    );
  }

  return <RatingGuideView guide={result.guide} />;
}

export default function RatingGuidePage() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          Panduan Klasifikasi Usia IGRS
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-ink-secondary">
          Acuan pengelompokan usia game digital berdasarkan regulasi Indonesia
          Content Rating System (Permenkominfo No. 2 Tahun 2024).
        </p>
      </header>

      <Suspense
        fallback={
          <div className="space-y-4">
            <div className="h-24 w-full animate-pulse rounded-xl bg-subtle" />
            <div className="grid gap-4 md:grid-cols-2">
              <div className="h-44 animate-pulse rounded-xl bg-subtle" />
              <div className="h-44 animate-pulse rounded-xl bg-subtle" />
            </div>
          </div>
        }
      >
        <RatingGuideContent />
      </Suspense>
    </div>
  );
}
