"use client";

import {
  ArrowLeft,
  Building2,
  Calendar,
  Flag,
  Gamepad2,
  Globe,
  History,
  Info,
  ShieldCheck,
  Tag,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CommunityRatingSection } from "@/components/public/CommunityRatingSection";
import { ScreenshotGallery } from "@/components/public/ScreenshotGallery";
import { IgrsAgeBadge } from "@/components/ui/IgrsAgeBadge";
import type {
  CommunityRatingEligibilityState,
  ContentSeverityLevel,
  PublicGameDetail,
  PublicReviewsResponse,
} from "@/lib/validators/public-catalog";

const GAME_MODE_LABELS: Record<string, string> = {
  single_player: "Single-Player",
  multiplayer: "Multiplayer",
  both: "Single & Multiplayer",
};

const UPDATE_TYPE_LABELS: Record<string, string> = {
  initial_release: "Rilis Perdana",
  minor_patch: "Minor Patch",
  content_update: "Content Update",
};

const SEVERITY_META: Record<
  ContentSeverityLevel,
  { label: string; className: string }
> = {
  none: {
    label: "Tidak Ada",
    className: "border-border-default bg-subtle text-ink-muted",
  },
  mild: {
    label: "Ringan",
    className: "border-state-info/30 bg-state-info-bg text-state-info",
  },
  moderate: {
    label: "Sedang",
    className: "border-state-warning/30 bg-state-warning-bg text-state-warning",
  },
  strong: {
    label: "Kuat",
    className: "border-state-danger/30 bg-state-danger-bg text-state-danger",
  },
};

export function GameDetailView({
  game,
  initialReviews,
  initialRatingState,
}: {
  game: PublicGameDetail;
  initialReviews: PublicReviewsResponse;
  initialRatingState: CommunityRatingEligibilityState;
}) {
  const [coverFailed, setCoverFailed] = useState(false);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs font-medium text-ink-secondary">
        <Link
          href="/games"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-md px-2 py-1 transition-colors hover:bg-subtle hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Kembali ke Katalog Game
        </Link>
        <span aria-hidden="true">/</span>
        <span className="truncate font-semibold text-ink">{game.title}</span>
      </nav>

      {/* Hero Header */}
      <header className="grid gap-6 rounded-2xl border border-border-default bg-surface p-5 shadow-xs lg:grid-cols-12 lg:p-6">
        <div className="relative aspect-[16/9] min-w-0 overflow-hidden rounded-xl border border-border-default bg-subtle lg:col-span-5">
          {game.cover_url && !coverFailed ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={game.cover_url}
              alt={`Sampul ${game.title}`}
              onError={() => setCoverFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-ink-muted">
              <Gamepad2 className="h-10 w-10" aria-hidden="true" />
              <span className="text-xs font-medium">Sampul Belum Tersedia</span>
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-col justify-between gap-4 lg:col-span-7">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {game.official_age_category ? (
                <IgrsAgeBadge code={game.official_age_category.code} size="md" />
              ) : null}
              {game.published_version ? (
                <span className="rounded-md border border-border-default bg-subtle px-2.5 py-1 font-mono text-xs font-bold text-ink tabular-nums">
                  v{game.published_version.version_number}
                </span>
              ) : null}
            </div>

            <h1 className="break-words text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              {game.title}
            </h1>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-ink-secondary">
              {game.studio ? (
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Building2 className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                  {game.studio.studio_name} ({game.studio.country})
                </span>
              ) : null}
              {game.publisher_name ? (
                <span className="text-xs text-ink-muted">
                  Penerbit: {game.publisher_name}
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {game.genres.map((genre) => (
                <span
                  key={genre.id}
                  className="inline-flex items-center gap-1 rounded-md border border-border-default bg-canvas px-2.5 py-1 text-xs font-medium text-ink-secondary"
                >
                  <Tag className="h-3 w-3 text-ink-muted" aria-hidden="true" />
                  {genre.name}
                </span>
              ))}
              {game.platforms.map((platform) => (
                <span
                  key={platform.id}
                  className="inline-flex items-center rounded-md bg-subtle px-2.5 py-1 text-xs font-medium text-ink-secondary"
                >
                  {platform.name}
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 border-t border-border-default pt-3 text-xs text-ink-muted tabular-nums">
            <span>{GAME_MODE_LABELS[game.game_mode] ?? game.game_mode}</span>
            <span className="inline-flex items-center gap-1">
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              {game.primary_language}
            </span>
            {game.release_date ? (
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                Rilis {game.release_date}
              </span>
            ) : null}
          </div>
        </div>
      </header>

      {/* Main Content Split: Sinopsis/Galeri + Zona A Official Classification */}
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Zona B: Sinopsis & Galeri Screenshot */}
        <section
          aria-labelledby="synopsis-gallery-heading"
          className="min-w-0 space-y-5 lg:col-span-7"
        >
          <div className="space-y-2 rounded-2xl border border-border-default bg-surface p-5 shadow-xs">
            <h2
              id="synopsis-gallery-heading"
              className="text-lg font-bold text-ink"
            >
              Tentang Game
            </h2>
            <p className="break-words whitespace-pre-line text-sm leading-relaxed text-ink-secondary">
              {game.description}
            </p>
          </div>

          <div className="space-y-3 rounded-2xl border border-border-default bg-surface p-5 shadow-xs">
            <h3 className="text-base font-bold text-ink">
              Galeri Tangkapan Layar
            </h3>
            <ScreenshotGallery
              title={game.title}
              screenshots={game.screenshots}
            />
          </div>
        </section>

        {/* Zona A: Official IGRS Age Classification & Content Indicators (RULE-01 & RULE-02) */}
        <aside
          aria-labelledby="official-igrs-heading"
          className="min-w-0 space-y-5 lg:col-span-5"
        >
          <div className="space-y-4 rounded-2xl border border-brand-primary/30 bg-surface p-5 shadow-xs">
            <div className="flex items-start justify-between gap-3 border-b border-border-default pb-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-primary">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  Klasifikasi Resmi
                </div>
                <h2
                  id="official-igrs-heading"
                  className="text-lg font-bold text-ink"
                >
                  Klasifikasi Usia Resmi IGRS
                </h2>
              </div>
              {game.official_age_category ? (
                <IgrsAgeBadge code={game.official_age_category.code} size="md" />
              ) : null}
            </div>

            {game.official_age_category ? (
              <div className="rounded-xl border border-border-default bg-canvas/70 p-3.5 text-sm">
                <p className="font-bold text-ink">
                  {game.official_age_category.name} (Minimal{" "}
                  {game.official_age_category.min_age} Tahun)
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  {game.official_age_category.description}
                </p>
              </div>
            ) : null}

            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-ink">
                Indikator Konten Resmi ({game.official_content_indicators.length})
              </h3>
              {game.official_content_indicators.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border-default bg-subtle/50 px-3.5 py-3 text-xs text-ink-muted">
                  Tidak ada indikator konten sensitif yang dilaporkan pada versi terbit ini.
                </p>
              ) : (
                <ul className="space-y-2">
                  {game.official_content_indicators.map((entry) => {
                    const sev = SEVERITY_META[entry.severity] ?? SEVERITY_META.none;
                    return (
                      <li
                        key={entry.indicator.id}
                        className="rounded-lg border border-border-default bg-canvas/50 p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-ink">
                            {entry.indicator.name}
                          </span>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${sev.className}`}
                          >
                            Intensitas: {sev.label}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                          {entry.indicator.description}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {game.version_history.length > 0 ? (
              <div className="space-y-2.5 border-t border-border-default pt-3">
                <h3 className="inline-flex items-center gap-1.5 text-sm font-bold text-ink">
                  <History className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                  Riwayat Versi Terklasifikasi
                </h3>
                <ul className="space-y-2">
                  {game.version_history.map((v) => (
                    <li
                      key={v.id}
                      className="rounded-lg border border-border-default bg-canvas/40 p-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-bold text-ink tabular-nums">
                          v{v.version_number}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-subtle px-2 py-0.5 text-ink-secondary">
                            {UPDATE_TYPE_LABELS[v.update_type] ?? v.update_type}
                          </span>
                          {v.is_published_version ? (
                            <span className="rounded bg-state-success-bg px-2 py-0.5 font-semibold text-state-success">
                              Aktif Terbit
                            </span>
                          ) : null}
                        </div>
                      </div>
                      {v.changelog ? (
                        <p className="mt-1 break-words text-ink-secondary">{v.changelog}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* RULE-02 Simulasi Konteks */}
            <div className="flex items-start gap-2.5 rounded-xl border border-state-info/30 bg-state-info-bg p-3 text-xs leading-relaxed text-state-info">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">
                  Simulasi Sistem Pendukung Klasifikasi Usia IGRS
                </p>
                <p className="mt-0.5">
                  Klasifikasi mengacu pada standar Permenkominfo No. 2/2024.{" "}
                  <Link
                    href="/rating-guide"
                    className="font-bold underline underline-offset-2"
                  >
                    Baca Panduan IGRS
                  </Link>
                </p>
              </div>
            </div>

            <div className="border-t border-border-default pt-3">
              <Link
                href={`/games/${encodeURIComponent(game.slug)}/feedback`}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border-default bg-canvas px-4 text-xs font-semibold text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10"
              >
                <Flag className="h-4 w-4 shrink-0 text-brand-primary" aria-hidden="true" />
                <span>Kirim Masukan Konten / Laporkan Game</span>
              </Link>
            </div>
          </div>
        </aside>
      </div>

      {/* Zona C & D: Penilaian Komunitas & Ulasan */}
      <CommunityRatingSection
        key={`${game.id}-${initialRatingState.status}-${initialRatingState.status === "resolved" ? `${String(initialRatingState.canRate)}-${initialRatingState.rating?.updated_at ?? "none"}` : "guest"}-${game.community_rating_summary.overall_average ?? "none"}-${game.community_rating_summary.total_ratings}`}
        slug={game.slug}
        initialSummary={game.community_rating_summary}
        initialReviews={initialReviews}
        initialRatingState={initialRatingState}
      />
    </div>
  );
}
