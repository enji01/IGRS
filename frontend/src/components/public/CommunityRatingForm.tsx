"use client";

import { AlertCircle, Loader2, Star, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  upsertCommunityRatingSchema,
  type PublicCommunityRatingItem,
  type PublicCommunityRatingSummary,
} from "@/lib/validators/public-catalog";

export const RATING_ASPECTS = [
  { key: "gameplay_rating", label: "Gameplay", hint: "Kontrol, mekanik, dan keseruan" },
  { key: "visuals_rating", label: "Visual", hint: "Kualitas grafis dan arahan seni" },
  { key: "audio_rating", label: "Audio", hint: "Musik latar dan efek suara" },
  { key: "story_rating", label: "Cerita", hint: "Narasi, dunia, dan karakter" },
  { key: "value_rating", label: "Nilai", hint: "Kedalaman konten & replayability" },
] as const;

type AspectKey = (typeof RATING_ASPECTS)[number]["key"];

export function CommunityRatingForm({
  slug,
  existingRating,
  onMutated,
}: {
  slug: string;
  existingRating: PublicCommunityRatingItem | null;
  onMutated: (result: {
    rating: PublicCommunityRatingItem | null;
    summary: PublicCommunityRatingSummary;
    feedbackMessage: string;
  }) => void;
}) {
  const [scores, setScores] = useState<Record<AspectKey, number>>({
    gameplay_rating: existingRating?.gameplay_rating ?? 0,
    visuals_rating: existingRating?.visuals_rating ?? 0,
    audio_rating: existingRating?.audio_rating ?? 0,
    story_rating: existingRating?.story_rating ?? 0,
    value_rating: existingRating?.value_rating ?? 0,
  });
  const [reviewTitle, setReviewTitle] = useState(
    existingRating?.review_title ?? "",
  );
  const [reviewBody, setReviewBody] = useState(
    existingRating?.review_body ?? "",
  );
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const selectedValues = Object.values(scores).filter((v) => v >= 1 && v <= 5);
  const previewAverage =
    selectedValues.length === 5
      ? (selectedValues.reduce((acc, v) => acc + v, 0) / 5).toFixed(2)
      : null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const parsed = upsertCommunityRatingSchema.safeParse({
      ...scores,
      review_title: reviewTitle,
      review_body: reviewBody,
    });

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      setErrorMessage(
        firstIssue?.message ?? "Lengkapi kelima skor aspek penilaian terlebih dahulu.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(
        `/api/games/${encodeURIComponent(slug)}/community-rating`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed.data),
        },
      );

      const json = (await response.json().catch(() => null)) as {
        message?: string;
        errors?: Record<string, string[]>;
        data?: {
          rating?: PublicCommunityRatingItem | null;
          summary?: PublicCommunityRatingSummary;
        };
      } | null;

      if (!response.ok || !json?.data?.summary) {
        const firstFieldErr = json?.errors
          ? Object.values(json.errors).flat()[0]
          : null;
        setErrorMessage(
          firstFieldErr ??
            json?.message ??
            "Gagal menyimpan penilaian. Silakan coba lagi.",
        );
        return;
      }

      const feedback = existingRating
        ? "Rating dan ulasan Anda berhasil diperbarui."
        : "Rating dan ulasan Anda berhasil disimpan.";
      setConfirmDelete(false);
      onMutated({
        rating: json.data.rating ?? null,
        summary: json.data.summary,
        feedbackMessage: feedback,
      });
    } catch {
      setErrorMessage("Koneksi ke server terputus. Silakan coba beberapa saat lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    setErrorMessage(null);
    setDeleting(true);

    try {
      const response = await fetch(
        `/api/games/${encodeURIComponent(slug)}/community-rating`,
        { method: "DELETE" },
      );

      const json = (await response.json().catch(() => null)) as {
        message?: string;
        data?: { summary?: PublicCommunityRatingSummary };
      } | null;

      if (!response.ok || !json?.data?.summary) {
        setErrorMessage(
          json?.message ?? "Gagal menghapus penilaian Anda. Silakan coba lagi.",
        );
        return;
      }

      setScores({
        gameplay_rating: 0,
        visuals_rating: 0,
        audio_rating: 0,
        story_rating: 0,
        value_rating: 0,
      });
      setReviewTitle("");
      setReviewBody("");
      setConfirmDelete(false);

      const feedback = "Rating Anda telah dihapus.";
      onMutated({
        rating: null,
        summary: json.data.summary,
        feedbackMessage: feedback,
      });
    } catch {
      setErrorMessage("Koneksi ke server terputus. Silakan coba beberapa saat lagi.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-5 rounded-xl border border-border-default bg-surface p-5 shadow-xs"
      noValidate
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-default pb-3">
        <div>
          <h3 className="text-base font-bold text-ink">
            {existingRating ? "Perbarui Penilaian Anda" : "Beri Penilaian Komunitas"}
          </h3>
          <p className="text-xs text-ink-secondary">
            Satu akun hanya menyimpan 1 rating aktif per game. Ulasan tertulis bersifat opsional.
          </p>
        </div>
        {previewAverage ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-border-default bg-subtle px-3 py-1.5 text-sm font-bold text-ink tabular-nums">
            <Star className="h-4 w-4 fill-state-warning text-state-warning" aria-hidden="true" />
            <span>Rata-rata: {previewAverage}</span>
          </div>
        ) : null}
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-state-danger/30 bg-state-danger-bg px-3.5 py-2.5 text-sm text-state-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      <div className="space-y-3">
        {RATING_ASPECTS.map((aspect) => {
          const currentVal = scores[aspect.key];
          return (
            <div
              key={aspect.key}
              className="flex flex-col gap-2 rounded-lg border border-border-default bg-canvas/60 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="text-sm font-semibold text-ink">{aspect.label}</p>
                <p className="text-xs text-ink-muted">{aspect.hint}</p>
              </div>
              <div
                role="radiogroup"
                aria-label={`Skor ${aspect.label}`}
                className="grid grid-cols-5 gap-1.5 sm:flex sm:flex-wrap sm:items-center"
              >
                {[1, 2, 3, 4, 5].map((value) => {
                  const selected = currentVal === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={`${aspect.label} skor ${value} dari 5`}
                      onClick={() =>
                        setScores((prev) => ({ ...prev, [aspect.key]: value }))
                      }
                      className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border text-sm font-bold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10 sm:min-w-10 ${
                        selected
                          ? "border-brand-primary bg-brand-primary text-white shadow-xs"
                          : "border-border-default bg-surface text-ink-secondary hover:border-brand-primary/60 hover:text-ink"
                      }`}
                    >
                      {value}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <div className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="community-review-title"
            className="block text-sm font-medium text-ink"
          >
            Judul Ulasan <span className="text-xs text-ink-muted">(Opsional, 3–150 karakter)</span>
          </label>
          <input
            id="community-review-title"
            type="text"
            maxLength={150}
            value={reviewTitle}
            onChange={(e) => setReviewTitle(e.target.value)}
            placeholder="Ringkasan pengalaman Anda memainkan game ini"
            className="min-h-11 w-full rounded-lg border border-border-default bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="community-review-body"
            className="block text-sm font-medium text-ink"
          >
            Ulasan Tertulis <span className="text-xs text-ink-muted">(Opsional, 10–2000 karakter — wajib jika mengisi judul)</span>
          </label>
          <textarea
            id="community-review-body"
            rows={4}
            maxLength={2000}
            value={reviewBody}
            onChange={(e) => setReviewBody(e.target.value)}
            placeholder="Bagikan kesan jujur Anda mengenai gameplay, visual, cerita, maupun performa."
            className="w-full rounded-lg border border-border-default bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button
          type="submit"
          disabled={submitting || deleting}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-10"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : null}
          {existingRating ? "Perbarui Rating" : "Kirim Rating"}
        </button>

        {existingRating && !confirmDelete ? (
          <button
            type="button"
            disabled={submitting || deleting}
            onClick={() => setConfirmDelete(true)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-state-danger/40 bg-surface px-4 text-sm font-semibold text-state-danger transition-colors hover:bg-state-danger-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-60 sm:min-h-10"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Hapus Rating
          </button>
        ) : null}

        {existingRating && confirmDelete ? (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-state-danger/30 bg-state-danger-bg px-3 py-1.5">
            <span className="text-xs font-medium text-state-danger">
              Hapus penilaian ini?
            </span>
            <button
              type="button"
              disabled={deleting}
              onClick={handleDelete}
              className="inline-flex min-h-9 items-center rounded-md bg-state-danger px-3 text-xs font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-60"
            >
              {deleting ? "Menghapus..." : "Ya, Hapus Rating"}
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => setConfirmDelete(false)}
              className="inline-flex min-h-9 items-center rounded-md border border-border-default bg-surface px-3 text-xs font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              Batal
            </button>
          </div>
        ) : null}
      </div>
    </form>
  );
}
