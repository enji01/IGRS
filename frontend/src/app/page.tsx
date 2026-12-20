import { ArrowRight, CheckCircle2, FileCheck2, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { PublicGameCard } from "@/components/public/PublicGameCard";
import { fetchPublicCatalogState, fetchPublicRatingGuideState } from "@/lib/public-server";
import { buildCatalogQueryParams, type PublicAgeCode } from "@/lib/validators/public-catalog";

const FALLBACK_AGE_TIERS: { code: PublicAgeCode; label: string; tone: string }[] = [
  { code: "SU", label: "Semua Umur", tone: "border-state-success/30 bg-state-success-bg text-state-success" },
  { code: "3+", label: "Usia 3+", tone: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  { code: "7+", label: "Usia 7+", tone: "border-state-info/30 bg-state-info-bg text-state-info" },
  { code: "13+", label: "Usia 13+", tone: "border-state-warning/30 bg-state-warning-bg text-state-warning" },
  { code: "15+", label: "Usia 15+", tone: "border-orange-200 bg-orange-50 text-orange-700" },
  { code: "18+", label: "Usia 18+", tone: "border-state-danger/30 bg-state-danger-bg text-state-danger" },
];

async function LandingLiveShowcase() {
  const [guideResult, catalogResult] = await Promise.all([
    fetchPublicRatingGuideState(),
    fetchPublicCatalogState({ sort: "latest" }, 3),
  ]);

  const stats = guideResult.status === "ready" ? guideResult.guide.stats : null;
  const featuredGames =
    catalogResult.status === "ready" ? catalogResult.catalog.data.slice(0, 3) : [];

  return (
    <>
      {stats ? (
        <section
          aria-label="Ringkasan Statistik Publik IGRS"
          className="grid gap-4 sm:grid-cols-3"
        >
          <div className="rounded-xl border border-border-default bg-surface p-5 shadow-xs">
            <p className="text-xs font-semibold text-ink-secondary">
              Game Rilis Terklasifikasi
            </p>
            <p className="mt-1 text-2xl font-bold text-ink tabular-nums">
              {stats.released_games_count}
            </p>
          </div>
          <div className="rounded-xl border border-border-default bg-surface p-5 shadow-xs">
            <p className="text-xs font-semibold text-ink-secondary">
              Studio Terverifikasi
            </p>
            <p className="mt-1 text-2xl font-bold text-ink tabular-nums">
              {stats.verified_studios_count}
            </p>
          </div>
          <div className="rounded-xl border border-border-default bg-surface p-5 shadow-xs">
            <p className="text-xs font-semibold text-ink-secondary">
              Kategori Klasifikasi IGRS
            </p>
            <p className="mt-1 text-2xl font-bold text-ink tabular-nums">
              {stats.categories_count}
            </p>
          </div>
        </section>
      ) : null}

      <section aria-labelledby="featured-games-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2
              id="featured-games-heading"
              className="text-xl font-semibold tracking-tight text-ink"
            >
              Game Rilis Terbaru
            </h2>
            <p className="text-sm text-ink-secondary">
              Daftar game publik yang telah memperoleh klasifikasi usia resmi IGRS.
            </p>
          </div>
          <Link
            href="/games"
            className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-brand-primary hover:underline"
          >
            <span>Lihat Semua Game</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {featuredGames.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featuredGames.map((game) => (
              <PublicGameCard key={game.id} game={game} />
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-border-default bg-surface p-6 text-center text-sm text-ink-secondary">
            Belum ada game yang dirilis ke katalog publik saat ini. Jelajahi{" "}
            <Link
              href="/rating-guide"
              className="font-semibold text-brand-primary hover:underline"
            >
              Panduan Klasifikasi IGRS
            </Link>{" "}
            untuk memahami kriteria penilaian usia.
          </div>
        )}
      </section>
    </>
  );
}

export default function HomePage() {
  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-6 sm:px-6 sm:py-12">
      <section className="rounded-2xl border border-border-default bg-surface p-5 shadow-xs sm:p-10">
        <div className="max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-state-info/30 bg-state-info-bg px-3 py-1 text-xs font-semibold text-state-info">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Simulasi Edukatif Standar IGRS (Permenkominfo No. 2/2024)</span>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-4xl">
            Integrated Game Rating System (IGRS)
          </h1>

          <p className="text-sm leading-relaxed text-ink-secondary sm:text-lg">
            Portal terpadu untuk orkestrasi pengajuan klasifikasi usia game, pra-analisis
            konten berbantuan AI, evaluasi manual evaluator independen, dan publikasi
            keputusan rating resmi secara transparan.
          </p>

          <div className="rounded-lg border border-border-default bg-subtle px-4 py-2.5 text-xs text-ink-secondary sm:text-sm">
            <span className="font-semibold text-ink">Catatan Simulasi:</span>{" "}
            Platform ini merupakan sistem pendukung simulasi akademik dan tidak
            mengeluarkan sertifikasi hukum resmi pemerintah.
          </div>

          <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:flex-wrap">
            <Link
              href="/login"
              className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-2 rounded-lg bg-brand-primary px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              <span>Masuk ke Portal</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/games"
              className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg border border-brand-primary bg-surface px-5 text-sm font-semibold text-brand-primary transition-colors hover:bg-brand-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              Jelajahi Katalog Game
            </Link>
            <Link
              href="/rating-guide"
              className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg border border-border-default bg-subtle px-5 text-sm font-medium text-ink transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              Panduan Klasifikasi IGRS
            </Link>
          </div>
        </div>
      </section>

      <Suspense
        fallback={
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="h-24 animate-pulse rounded-xl bg-subtle" />
            <div className="h-24 animate-pulse rounded-xl bg-subtle" />
            <div className="h-24 animate-pulse rounded-xl bg-subtle" />
          </div>
        }
      >
        <LandingLiveShowcase />
      </Suspense>

      <section aria-labelledby="igrs-tiers-heading" className="space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2
              id="igrs-tiers-heading"
              className="text-xl font-semibold tracking-tight text-ink"
            >
              Kelompok Klasifikasi Usia IGRS
            </h2>
            <p className="text-sm text-ink-secondary">
              Pilih kategori usia untuk langsung menelusuri game yang sesuai di
              katalog publik.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {FALLBACK_AGE_TIERS.map((tier) => {
            const hrefParams = buildCatalogQueryParams({
              age_category: [tier.code],
            });
            return (
              <Link
                key={tier.code}
                href={`/games?${hrefParams.toString()}`}
                className="flex flex-col justify-between gap-2 rounded-xl border border-border-default bg-surface p-4 shadow-xs transition-colors hover:border-brand-primary hover:bg-brand-subtle/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
              >
                <span
                  className={`font-mono inline-flex w-fit items-center rounded-md border px-2.5 py-0.5 text-xs font-bold ${tier.tone}`}
                >
                  {tier.code}
                </span>
                <span className="text-sm font-medium text-ink">{tier.label}</span>
              </Link>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="igrs-pillars-heading" className="grid gap-4 md:grid-cols-3">
        <h2 id="igrs-pillars-heading" className="sr-only">
          Pilar Utama Platform IGRS
        </h2>

        <article className="space-y-2.5 rounded-xl border border-border-default bg-surface p-5 shadow-xs">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-state-info-bg text-brand-primary">
            <FileCheck2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="text-base font-semibold text-ink">
            Pra-Analisis &amp; Workbench Evaluator
          </h3>
          <p className="text-sm leading-relaxed text-ink-secondary">
            Pengajuan game diproses melalui asesmen konten terstruktur, penyimpanan
            aset privat, dan tinjauan evaluator sebelum dipublikasikan.
          </p>
        </article>

        <article className="space-y-2.5 rounded-xl border border-border-default bg-surface p-5 shadow-xs">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-state-success-bg text-state-success">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="text-base font-semibold text-ink">
            Keamanan Sesi BFF &amp; RBAC
          </h3>
          <p className="text-sm leading-relaxed text-ink-secondary">
            Identitas pengguna diproteksi cookie HttpOnly pada server Next.js dengan
            otorisasi peran Player, Developer, Evaluator, dan Administrator.
          </p>
        </article>

        <article className="space-y-2.5 rounded-xl border border-border-default bg-surface p-5 shadow-xs">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-state-warning-bg text-state-warning">
            <Users className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="text-base font-semibold text-ink">
            Pemisahan Rating Resmi &amp; Komunitas
          </h3>
          <p className="text-sm leading-relaxed text-ink-secondary">
            Klasifikasi usia resmi IGRS dipisahkan secara tegas dari ulasan publik dan
            umpan balik komunitas agar regulasi tetap objektif.
          </p>
        </article>
      </section>
    </div>
  );
}
