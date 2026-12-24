"use client";

import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Flag, Lock, LogIn, MessageSquareText, Star } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import {
  CommunityRatingForm,
  RATING_ASPECTS,
} from "@/components/public/CommunityRatingForm";
import { AvatarBadge } from "@/components/ui/AvatarBadge";
import {
  sanitizePublicReviewsPayload,
  type CommunityRatingEligibilityState,
  type PublicCommunityRatingSummary,
  type PublicReviewSortOption,
  type PublicReviewsResponse,
} from "@/lib/validators/public-catalog";

function formatShortDate(iso: string | null): string {
  if (!iso) return "";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso.slice(0, 10);
  return parsed.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getAspectSummaryValue(
  summary: PublicCommunityRatingSummary,
  key: (typeof RATING_ASPECTS)[number]["key"],
): number | null {
  switch (key) {
    case "gameplay_rating":
      return summary.aspects.gameplay;
    case "visuals_rating":
      return summary.aspects.visuals;
    case "audio_rating":
      return summary.aspects.audio;
    case "story_rating":
      return summary.aspects.story;
    case "value_rating":
      return summary.aspects.value;
  }
}

export function CommunityRatingSection({
  slug,
  initialSummary,
  initialReviews,
  initialRatingState,
}: {
  slug: string;
  initialSummary: PublicCommunityRatingSummary;
  initialReviews: PublicReviewsResponse;
  initialRatingState: CommunityRatingEligibilityState;
}) {
  const [summary, setSummary] =
    useState<PublicCommunityRatingSummary>(initialSummary);
  const [reviews, setReviews] = useState<PublicReviewsResponse>(initialReviews);
  const [ratingState, setRatingState] =
    useState<CommunityRatingEligibilityState>(initialRatingState);

  const [sort, setSort] = useState<PublicReviewSortOption>("latest");
  const [hasReviewOnly, setHasReviewOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [mutationFeedback, setMutationFeedback] = useState<string | null>(null);
  const fetchAbortRef = useRef<AbortController | null>(null);
  const fetchSeqRef = useRef(0);

  async function fetchReviews(
    nextPage: number,
    nextSort: PublicReviewSortOption,
    nextHasReview: boolean,
  ) {
    fetchAbortRef.current?.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;
    const seq = ++fetchSeqRef.current;

    setLoadingReviews(true);
    setReviewError(null);
    try {
      const qs = new URLSearchParams();
      qs.set("page", String(nextPage));
      qs.set("per_page", "10");
      qs.set("sort", nextSort);
      if (nextHasReview) {
        qs.set("has_review", "1");
      }
      const res = await fetch(
        `/api/public/games/${encodeURIComponent(slug)}/reviews?${qs.toString()}`,
        { signal: controller.signal },
      );
      if (seq !== fetchSeqRef.current) return;
      if (!res.ok) {
        setReviewError("Daftar ulasan gagal dimuat. Silakan coba sesaat lagi.");
        return;
      }
      const raw = (await res.json()) as unknown;
      if (seq !== fetchSeqRef.current) return;
      setReviews(sanitizePublicReviewsPayload(raw));
      setPage(nextPage);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      if (seq === fetchSeqRef.current) {
        setReviewError("Koneksi terputus saat memuat ulasan.");
      }
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoadingReviews(false);
      }
    }
  }

  return (
    <section
      aria-labelledby="community-rating-heading"
      className="space-y-6 rounded-2xl border border-border-default bg-subtle/45 p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-default pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-border-default bg-surface px-3 py-1 text-xs font-semibold text-ink-secondary">
            <MessageSquareText className="h-3.5 w-3.5 text-brand-primary" aria-hidden="true" />
            Penilaian Komunitas (Non-Resmi)
          </div>
          <h2
            id="community-rating-heading"
            className="text-xl font-bold text-ink"
          >
            Rating &amp; Ulasan Pemain
          </h2>
          <p className="text-xs leading-relaxed text-ink-secondary">
            Skor komunitas mencerminkan pengalaman bermain pemain dan tidak
            memengaruhi klasifikasi usia resmi IGRS.
          </p>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-border-default bg-surface px-4 py-3 tabular-nums">
          <Star
            className="h-7 w-7 fill-state-warning text-state-warning"
            aria-hidden="true"
          />
          <div>
            <p className="text-2xl font-bold leading-none text-ink">
              {summary.overall_average !== null
                ? summary.overall_average
                : "—"}
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              {summary.total_ratings > 0
                ? `${summary.total_ratings} penilaian`
                : "Belum ada rating"}
            </p>
          </div>
        </div>
      </div>

      {/* Zona C: Breakdown 5-Aspek & Distribusi Bintang */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="min-w-0 space-y-3 rounded-xl border border-border-default bg-surface p-4">
          <h3 className="text-sm font-bold text-ink">Rata-Rata 5 Aspek</h3>
          <div className="space-y-2.5">
            {RATING_ASPECTS.map((aspect) => {
              const avg = getAspectSummaryValue(summary, aspect.key);
              const pct = avg !== null ? Math.min(100, Math.max(0, (avg / 5) * 100)) : 0;
              return (
                <div key={aspect.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span className="text-ink-secondary">{aspect.label}</span>
                    <span className="font-bold text-ink tabular-nums">
                      {avg !== null ? `${avg.toFixed(1)} / 5` : "—"}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-subtle">
                    <div
                      className="h-full rounded-full bg-brand-primary transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="min-w-0 space-y-3 rounded-xl border border-border-default bg-surface p-4">
          <h3 className="text-sm font-bold text-ink">Distribusi Bintang</h3>
          <div className="space-y-2">
            {(["5", "4", "3", "2", "1"] as const).map((star) => {
              const count = summary.distribution[star] ?? 0;
              const pct =
                summary.total_ratings > 0
                  ? Math.round((count / summary.total_ratings) * 100)
                  : 0;
              return (
                <div
                  key={star}
                  className="flex items-center gap-3 text-xs tabular-nums"
                >
                  <span className="w-16 shrink-0 whitespace-nowrap font-semibold text-ink">
                    {star} Bintang
                  </span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-subtle">
                    <div
                      className="h-full rounded-full bg-state-warning transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-10 text-right font-medium text-ink-muted">
                    {count}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Zona D: Form Interaktif / Status Eligibilitas RULE-06 */}
      {ratingState.status === "guest" ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border-default bg-surface p-5">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-ink">
              Ingin memberi rating dan ulasan?
            </h3>
            <p className="text-xs text-ink-secondary">
              Masuk dengan akun Player terverifikasi untuk menilai 5 aspek game ini.
            </p>
          </div>
          <Link
            href={`/login?redirect=${encodeURIComponent(`/games/${slug}`)}`}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            Masuk untuk Memberi Rating
          </Link>
        </div>
      ) : !ratingState.canRate ? (
        <div className="flex items-start gap-3 rounded-xl border border-border-default bg-surface p-5 text-sm text-ink-secondary">
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-state-warning" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-bold text-ink">
              Penilaian dinonaktifkan untuk akun Anda
            </p>
            <p className="text-xs leading-relaxed">
              {ratingState.conflictReason ??
                "Berdasarkan aturan independensi IGRS (RULE-06), akun dengan konflik kepentingan atau tanpa peran Player tidak dapat menilai game ini."}
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {mutationFeedback ? (
            <div
              role="status"
              className="flex items-start gap-2 rounded-lg border border-state-success/30 bg-state-success-bg px-4 py-3 text-sm text-state-success"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{mutationFeedback}</span>
            </div>
          ) : null}
          <CommunityRatingForm
            key={ratingState.rating?.id ?? "new"}
            slug={slug}
            existingRating={ratingState.rating}
            onMutated={({ rating, summary: nextSummary, feedbackMessage }) => {
              setSummary(nextSummary);
              setMutationFeedback(feedbackMessage);
              setRatingState((prev) =>
                prev.status === "resolved" ? { ...prev, rating } : prev,
              );
              void fetchReviews(1, sort, hasReviewOnly);
            }}
          />
        </div>
      )}

      {/* Daftar Ulasan Komunitas + Filter & Paginasi */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold text-ink">
            Daftar Ulasan ({reviews.meta.total})
          </h3>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border-default bg-surface px-3 text-xs font-medium text-ink sm:min-h-10">
              <input
                type="checkbox"
                checked={hasReviewOnly}
                onChange={(e) => {
                  const nextVal = e.target.checked;
                  setHasReviewOnly(nextVal);
                  void fetchReviews(1, sort, nextVal);
                }}
                className="h-4 w-4 rounded border-border-default accent-brand-primary"
              />
              Hanya dengan ulasan tertulis
            </label>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-ink-secondary">
              <span>Urutkan:</span>
              <select
                aria-label="Urutkan ulasan"
                value={sort}
                onChange={(e) => {
                  const nextSort = e.target.value as PublicReviewSortOption;
                  setSort(nextSort);
                  void fetchReviews(1, nextSort, hasReviewOnly);
                }}
                className="min-h-11 rounded-lg border border-border-default bg-surface px-3 text-xs font-semibold text-ink sm:min-h-10"
              >
                <option value="latest">Terbaru</option>
                <option value="highest">Rating Tertinggi</option>
                <option value="lowest">Rating Terendah</option>
              </select>
            </label>
          </div>
        </div>

        {reviewError ? (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-state-danger/30 bg-state-danger-bg px-4 py-3 text-xs text-state-danger"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{reviewError}</span>
          </div>
        ) : null}

        {loadingReviews ? (
          <div className="space-y-3" aria-busy="true">
            <div className="h-24 animate-pulse rounded-xl bg-surface" />
            <div className="h-24 animate-pulse rounded-xl bg-surface" />
          </div>
        ) : reviews.data.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border-default bg-surface px-5 py-8 text-center text-sm text-ink-muted">
            Belum ada rating atau ulasan komunitas yang cocok dengan filter ini.
          </div>
        ) : (
          <div className="space-y-3">
            {reviews.data.map((item) => (
              <article
                key={item.id}
                className="space-y-3 rounded-xl border border-border-default bg-surface p-4 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <AvatarBadge
                      fullName={item.reviewer?.full_name ?? "Pengguna IGRS"}
                      profilePicture={item.reviewer?.profile_picture}
                      size="sm"
                    />
                    <div>
                      <p className="text-sm font-bold text-ink">
                        {item.reviewer?.full_name ?? "Pengguna IGRS"}
                      </p>
                      <p className="text-xs text-ink-muted tabular-nums">
                        @{item.reviewer?.username ?? "player"}
                        {item.updated_at
                          ? ` • ${formatShortDate(item.updated_at)}`
                          : ""}
                      </p>
                    </div>
                  </div>

                  <div className="inline-flex items-center gap-1 rounded-md border border-border-default bg-subtle px-2.5 py-1 text-xs font-bold text-ink tabular-nums">
                    <Star
                      className="h-3.5 w-3.5 fill-state-warning text-state-warning"
                      aria-hidden="true"
                    />
                    <span>{item.overall_rating.toFixed(1)}</span>
                  </div>
                </div>

                {item.review_title || item.review_body ? (
                  <div className="min-w-0 space-y-1">
                    {item.review_title ? (
                      <h4 className="break-words text-sm font-bold text-ink">
                        {item.review_title}
                      </h4>
                    ) : null}
                    {item.review_body ? (
                      <p className="break-words whitespace-pre-line text-sm leading-relaxed text-ink-secondary">
                        {item.review_body}
                      </p>
                    ) : null}
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-default pt-2.5 text-xs text-ink-muted tabular-nums">
                  <div className="flex flex-wrap gap-2">
                    <span>Gameplay {item.gameplay_rating}/5</span>
                    <span>Visual {item.visuals_rating}/5</span>
                    <span>Audio {item.audio_rating}/5</span>
                    <span>Cerita {item.story_rating}/5</span>
                    <span>Nilai {item.value_rating}/5</span>
                  </div>
                  {!(
                    ratingState.status === "resolved" &&
                    ratingState.rating?.id === item.id
                  ) ? (
                    <Link
                      href={`/games/${encodeURIComponent(slug)}/feedback?tab=report&target=review&ratingId=${item.id}`}
                      className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 font-semibold text-ink-secondary transition-colors hover:bg-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10"
                    >
                      <Flag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Laporkan Ulasan</span>
                    </Link>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}

        {reviews.meta.last_page > 1 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="button"
              disabled={page <= 1 || loadingReviews}
              onClick={() => void fetchReviews(page - 1, sort, hasReviewOnly)}
              className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-border-default bg-surface px-3.5 text-xs font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-10"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              Sebelumnya
            </button>
            <span className="text-xs font-medium text-ink-secondary tabular-nums">
              Halaman {reviews.meta.current_page} dari {reviews.meta.last_page}
            </span>
            <button
              type="button"
              disabled={page >= reviews.meta.last_page || loadingReviews}
              onClick={() => void fetchReviews(page + 1, sort, hasReviewOnly)}
              className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-border-default bg-surface px-3.5 text-xs font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-10"
            >
              Berikutnya
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
