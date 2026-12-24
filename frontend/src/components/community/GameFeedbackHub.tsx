"use client";

import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Flag,
  Lock,
  MessageSquarePlus,
  Send,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { FormAlert } from "@/components/ui/FormAlert";
import { parseBffError } from "@/lib/bff-error";
import {
  COMMUNITY_REPORT_REASONS,
  COMMUNITY_REPORT_REASON_LABELS,
  CONTENT_FEEDBACK_TYPES,
  CONTENT_FEEDBACK_TYPE_LABELS,
  CONTENT_SEVERITY_LEVELS,
  SUGGESTED_SEVERITY_LABELS,
  storeCommunityReportSchema,
  storeContentFeedbackSchema,
  translateCommunityFeedbackError,
  type CommunityReportReasonCategory,
  type ContentFeedbackType,
  type FeedbackContextData,
} from "@/lib/validators/community-feedback";
import type { ContentSeverityLevel } from "@/lib/validators/public-catalog";

export function GameFeedbackHub({
  game,
  initialContext,
  initialTab = "feedback",
  initialTargetType = "game",
  initialRatingId = null,
}: {
  game: { id: number; title: string; slug: string };
  initialContext: FeedbackContextData;
  initialTab?: "feedback" | "report";
  initialTargetType?: "game" | "community_rating";
  initialRatingId?: number | null;
}) {
  const [context] = useState<FeedbackContextData>(initialContext);
  const [activeTab, setActiveTab] = useState<"feedback" | "report">(initialTab);

  // Tab 1: Content Feedback state
  const [feedbackType, setFeedbackType] =
    useState<ContentFeedbackType>("missing_indicator");
  const [indicatorId, setIndicatorId] = useState<string>(
    initialContext.indicators[0] ? String(initialContext.indicators[0].id) : "",
  );
  const [suggestedSeverity, setSuggestedSeverity] = useState<
    ContentSeverityLevel | ""
  >("moderate");
  const [feedbackDescription, setFeedbackDescription] = useState("");
  const [evidenceNote, setEvidenceNote] = useState("");
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  // Tab 2: Community Report state
  const [reportTargetType, setReportTargetType] = useState<
    "game" | "community_rating"
  >(initialTargetType);
  const [selectedRatingId, setSelectedRatingId] = useState<string>(
    initialRatingId
      ? String(initialRatingId)
      : initialContext.recent_reviews[0]
        ? String(initialContext.recent_reviews[0].id)
        : "",
  );
  const [reasonCategory, setReasonCategory] =
    useState<CommunityReportReasonCategory>("spam");
  const [reportDescription, setReportDescription] = useState("");
  const [reportBusy, setReportBusy] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportSuccess, setReportSuccess] = useState<string | null>(null);

  const selectedReviewInList = useMemo(() => {
    const idNum = Number(selectedRatingId);
    if (!Number.isSafeInteger(idNum) || idNum < 1) return null;
    return context.recent_reviews.find((r) => r.id === idNum) ?? null;
  }, [context.recent_reviews, selectedRatingId]);

  const showDeepLinkFallbackLabel = useMemo(() => {
    const idNum = Number(selectedRatingId);
    return (
      reportTargetType === "community_rating" &&
      Number.isSafeInteger(idNum) &&
      idNum >= 1 &&
      !selectedReviewInList
    );
  }, [reportTargetType, selectedRatingId, selectedReviewInList]);

  async function handleSubmitFeedback(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedbackError(null);
    setFeedbackSuccess(null);

    const parsedIndicator = indicatorId ? Number(indicatorId) : null;
    const candidate = {
      feedback_type: feedbackType,
      indicator_id:
        parsedIndicator && Number.isSafeInteger(parsedIndicator)
          ? parsedIndicator
          : null,
      suggested_severity: suggestedSeverity || null,
      description: feedbackDescription,
      evidence_note: evidenceNote,
    };

    const validated = storeContentFeedbackSchema.safeParse(candidate);
    if (!validated.success) {
      const firstErr =
        Object.values(validated.error.flatten().fieldErrors).flat()[0] ??
        "Periksa kembali isian masukan konten Anda.";
      setFeedbackError(firstErr);
      return;
    }

    setFeedbackBusy(true);
    try {
      const res = await fetch(
        `/api/games/${encodeURIComponent(game.slug)}/content-feedback`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(validated.data),
        },
      );

      if (!res.ok) {
        const err = await parseBffError(res);
        setFeedbackError(translateCommunityFeedbackError(err.code, err.message));
        return;
      }

      const json = (await res.json()) as { message?: string };
      setFeedbackSuccess(
        json.message ??
          "Masukan konten berhasil dikirim dan masuk ke antrean peninjauan Evaluator.",
      );
      setFeedbackDescription("");
      setEvidenceNote("");
    } catch {
      setFeedbackError("Gagal menghubungi server saat mengirim masukan konten.");
    } finally {
      setFeedbackBusy(false);
    }
  }

  async function handleSubmitReport(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setReportError(null);
    setReportSuccess(null);

    const parsedRatingId =
      reportTargetType === "community_rating" && selectedRatingId
        ? Number(selectedRatingId)
        : null;

    const candidate = {
      target_type: reportTargetType,
      target_id:
        reportTargetType === "community_rating"
          ? parsedRatingId
          : game.id,
      reason_category: reasonCategory,
      description: reportDescription,
    };

    const validated = storeCommunityReportSchema.safeParse(candidate);
    if (!validated.success) {
      const firstErr =
        Object.values(validated.error.flatten().fieldErrors).flat()[0] ??
        "Periksa kembali isian laporan Anda.";
      setReportError(firstErr);
      return;
    }

    setReportBusy(true);
    try {
      const res = await fetch(
        `/api/games/${encodeURIComponent(game.slug)}/reports`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(validated.data),
        },
      );

      if (!res.ok) {
        const err = await parseBffError(res);
        setReportError(translateCommunityFeedbackError(err.code, err.message));
        return;
      }

      const json = (await res.json()) as { message?: string };
      setReportSuccess(
        json.message ??
          "Laporan komunitas berhasil dikirim untuk ditindaklanjuti Administrator.",
      );
      setReportDescription("");
    } catch {
      setReportError("Gagal menghubungi server saat mengirim laporan komunitas.");
    } finally {
      setReportBusy(false);
    }
  }

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/games/${encodeURIComponent(game.slug)}`}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border-default bg-surface px-3.5 text-sm font-semibold text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Kembali ke Halaman Game</span>
        </Link>

        <Link
          href="/dashboard"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border-default bg-surface px-3.5 text-sm font-semibold text-brand-primary transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10"
        >
          <span>Lihat Aktivitas Saya</span>
        </Link>
      </div>

      <header className="min-w-0 space-y-2 rounded-2xl border border-border-default bg-surface p-5 shadow-xs sm:p-6">
        <p className="text-xs font-bold uppercase tracking-wider text-brand-primary">
          Partisipasi Komunitas IGRS
        </p>
        <h1 className="break-words text-xl font-bold tracking-tight text-ink sm:text-2xl">
          Masukan Konten &amp; Pelaporan — {game.title}
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-ink-secondary">
          Bantu menjaga akurasi klasifikasi usia IGRS dengan melaporkan ketidaksesuaian indikator konten kepada Evaluator atau melaporkan pelanggaran komunitas kepada Moderator Admin.
        </p>
      </header>

      <div
        role="tablist"
        aria-label="Jenis partisipasi komunitas"
        className="grid grid-cols-1 gap-2 rounded-xl border border-border-default bg-surface p-1.5 sm:grid-cols-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "feedback"}
          onClick={() => setActiveTab("feedback")}
          className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-center text-sm font-semibold leading-snug transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10 ${
            activeTab === "feedback"
              ? "bg-brand-primary text-white shadow-xs"
              : "text-ink-secondary hover:bg-subtle hover:text-ink"
          }`}
        >
          <MessageSquarePlus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Masukan Konten IGRS</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "report"}
          onClick={() => setActiveTab("report")}
          className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-center text-sm font-semibold leading-snug transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10 ${
            activeTab === "report"
              ? "bg-brand-primary text-white shadow-xs"
              : "text-ink-secondary hover:bg-subtle hover:text-ink"
          }`}
        >
          <Flag className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Laporkan Pelanggaran</span>
        </button>
      </div>

      {activeTab === "feedback" ? (
        <section
          role="tabpanel"
          aria-label="Form Masukan Konten IGRS"
          className="min-w-0 space-y-5 rounded-2xl border border-border-default bg-surface p-5 shadow-xs sm:p-6"
        >
          {feedbackSuccess ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-state-success/30 bg-state-success-bg p-4 text-sm text-state-success"
            >
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div className="min-w-0 space-y-1">
                <p className="font-semibold">{feedbackSuccess}</p>
                <Link
                  href="/dashboard"
                  className="inline-block text-xs font-bold underline underline-offset-2"
                >
                  Pantau status masukan di Dashboard Saya
                </Link>
              </div>
            </div>
          ) : null}

          {feedbackError ? (
            <FormAlert variant="danger" message={feedbackError} />
          ) : null}

          {!context.can_submit_feedback ? (
            <div className="flex items-start gap-3 rounded-xl border border-state-warning/30 bg-state-warning-bg p-4 text-sm text-ink-secondary">
              <Lock
                className="mt-0.5 h-5 w-5 shrink-0 text-state-warning"
                aria-hidden="true"
              />
              <div className="min-w-0 space-y-1">
                <p className="font-bold text-ink">
                  Pengiriman masukan konten tidak tersedia saat ini
                </p>
                <p className="break-words text-xs leading-relaxed">
                  {translateCommunityFeedbackError(
                    context.feedback_conflict_code ?? undefined,
                    context.feedback_conflict_reason ?? undefined,
                  )}
                </p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitFeedback} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="feedback-type-select"
                    className="block text-sm font-semibold text-ink"
                  >
                    Jenis Masukan Konten
                  </label>
                  <select
                    id="feedback-type-select"
                    value={feedbackType}
                    onChange={(e) =>
                      setFeedbackType(e.target.value as ContentFeedbackType)
                    }
                    className="min-h-11 w-full rounded-lg border border-border-default bg-canvas px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10"
                  >
                    {CONTENT_FEEDBACK_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {CONTENT_FEEDBACK_TYPE_LABELS[type]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="feedback-severity-select"
                    className="block text-sm font-semibold text-ink"
                  >
                    Usulan Tingkat Keparahan (Opsional)
                  </label>
                  <select
                    id="feedback-severity-select"
                    value={suggestedSeverity}
                    onChange={(e) =>
                      setSuggestedSeverity(
                        e.target.value as ContentSeverityLevel | "",
                      )
                    }
                    className="min-h-11 w-full rounded-lg border border-border-default bg-canvas px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10"
                  >
                    <option value="">Tidak mengusulkan perubahan intensitas</option>
                    {CONTENT_SEVERITY_LEVELS.map((sev) => (
                      <option key={sev} value={sev}>
                        {SUGGESTED_SEVERITY_LABELS[sev]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="feedback-indicator-select"
                  className="block text-sm font-semibold text-ink"
                >
                  Indikator Konten IGRS Terkait (Opsional)
                </label>
                <select
                  id="feedback-indicator-select"
                  value={indicatorId}
                  onChange={(e) => setIndicatorId(e.target.value)}
                  className="min-h-11 w-full rounded-lg border border-border-default bg-canvas px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10"
                >
                  <option value="">Umum / Seluruh Klasifikasi Game</option>
                  {context.indicators.map((ind) => (
                    <option key={ind.id} value={String(ind.id)}>
                      {ind.name} ({ind.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="feedback-description-input"
                  className="block text-sm font-semibold text-ink"
                >
                  Deskripsi Masukan Konten
                </label>
                <textarea
                  id="feedback-description-input"
                  rows={4}
                  required
                  minLength={10}
                  maxLength={2000}
                  value={feedbackDescription}
                  onChange={(e) => setFeedbackDescription(e.target.value)}
                  placeholder="Jelaskan adegan, mekanik, atau indikator konten yang menurut Anda perlu ditinjau ulang (minimal 10 karakter)."
                  className="w-full rounded-lg border border-border-default bg-canvas p-3 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="feedback-evidence-input"
                  className="block text-sm font-semibold text-ink"
                >
                  Catatan Bukti / Lokasi Level (Opsional)
                </label>
                <input
                  id="feedback-evidence-input"
                  type="text"
                  maxLength={500}
                  value={evidenceNote}
                  onChange={(e) => setEvidenceNote(e.target.value)}
                  placeholder="Contoh: Babak 3 misi gua atau menit ke-12 cutscene."
                  className="min-h-11 w-full rounded-lg border border-border-default bg-canvas px-3 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10"
                />
              </div>

              <button
                type="submit"
                disabled={feedbackBusy}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-10 sm:w-auto"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>
                  {feedbackBusy ? "Mengirim Masukan..." : "Kirim Masukan Konten"}
                </span>
              </button>
            </form>
          )}
        </section>
      ) : (
        <section
          role="tabpanel"
          aria-label="Form Pelaporan Pelanggaran Komunitas"
          className="min-w-0 space-y-5 rounded-2xl border border-border-default bg-surface p-5 shadow-xs sm:p-6"
        >
          {reportSuccess ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-state-success/30 bg-state-success-bg p-4 text-sm text-state-success"
            >
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div className="min-w-0 space-y-1">
                <p className="font-semibold">{reportSuccess}</p>
                <Link
                  href="/dashboard"
                  className="inline-block text-xs font-bold underline underline-offset-2"
                >
                  Pantau status laporan di Dashboard Saya
                </Link>
              </div>
            </div>
          ) : null}

          {reportError ? (
            <FormAlert variant="danger" message={reportError} />
          ) : null}

          <form onSubmit={handleSubmitReport} className="space-y-4">
            {!context.can_submit_report ? (
              <div className="flex items-start gap-3 rounded-xl border border-state-warning/30 bg-state-warning-bg p-4 text-sm text-ink-secondary">
                <Lock
                  className="mt-0.5 h-5 w-5 shrink-0 text-state-warning"
                  aria-hidden="true"
                />
                <div className="min-w-0 space-y-1">
                  <p className="font-bold text-ink">
                    Pelaporan tidak tersedia untuk akun Anda
                  </p>
                  <p className="break-words text-xs leading-relaxed">
                    {translateCommunityFeedbackError(
                      context.report_conflict_code ?? undefined,
                      context.report_conflict_reason ?? undefined,
                    )}
                  </p>
                </div>
              </div>
            ) : null}

            <div className="space-y-2">
              <span className="block text-sm font-semibold text-ink">
                Target Laporan
              </span>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={!context.can_submit_report}
                  onClick={() => setReportTargetType("game")}
                  className={`flex min-h-11 items-center gap-2 rounded-xl border px-3.5 py-2.5 text-left text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-10 ${
                    reportTargetType === "game"
                      ? "border-brand-primary bg-brand-primary/10 text-brand-primary"
                      : "border-border-default bg-canvas text-ink hover:bg-subtle"
                  }`}
                >
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Halaman Game Ini</span>
                </button>

                <button
                  type="button"
                  disabled={!context.can_submit_report}
                  onClick={() => setReportTargetType("community_rating")}
                  className={`flex min-h-11 items-center gap-2 rounded-xl border px-3.5 py-2.5 text-left text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-10 ${
                    reportTargetType === "community_rating"
                      ? "border-brand-primary bg-brand-primary/10 text-brand-primary"
                      : "border-border-default bg-canvas text-ink hover:bg-subtle"
                  }`}
                >
                  <Flag className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Ulasan Pemain Lain</span>
                </button>
              </div>
            </div>

            {reportTargetType === "community_rating" ? (
              <div className="space-y-2">
                <label
                  htmlFor="report-review-select"
                  className="block text-sm font-semibold text-ink"
                >
                  Pilih Ulasan yang Dilaporkan
                </label>
                {showDeepLinkFallbackLabel ? (
                  <div className="rounded-lg border border-state-info/30 bg-state-info-bg px-3.5 py-2.5 text-xs font-semibold text-state-info">
                    Target tautan langsung: Ulasan Terpilih #{selectedRatingId}
                  </div>
                ) : null}
                <select
                  id="report-review-select"
                  value={selectedRatingId}
                  onChange={(e) => setSelectedRatingId(e.target.value)}
                  className="min-h-11 w-full rounded-lg border border-border-default bg-canvas px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10"
                >
                  {showDeepLinkFallbackLabel ? (
                    <option value={selectedRatingId}>
                      Ulasan Terpilih #{selectedRatingId}
                    </option>
                  ) : null}
                  {context.recent_reviews.length === 0 && !showDeepLinkFallbackLabel ? (
                    <option value="">Belum ada ulasan komunitas tertulis</option>
                  ) : null}
                  {context.recent_reviews.map((rev) => (
                    <option key={rev.id} value={String(rev.id)}>
                      #{rev.id} — @{rev.reviewer?.username ?? "player"}:{" "}
                      {(rev.review_title || rev.review_body || "").slice(0, 70)}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <label
                htmlFor="report-reason-select"
                className="block text-sm font-semibold text-ink"
              >
                Kategori Pelanggaran
              </label>
              <select
                id="report-reason-select"
                value={reasonCategory}
                onChange={(e) =>
                  setReasonCategory(
                    e.target.value as CommunityReportReasonCategory,
                  )
                }
                className="min-h-11 w-full rounded-lg border border-border-default bg-canvas px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10"
              >
                {COMMUNITY_REPORT_REASONS.map((reason) => (
                  <option key={reason} value={reason}>
                    {COMMUNITY_REPORT_REASON_LABELS[reason]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="report-description-input"
                className="block text-sm font-semibold text-ink"
              >
                Deskripsi Laporan Pelanggaran
              </label>
              <textarea
                id="report-description-input"
                rows={4}
                required
                minLength={10}
                maxLength={2000}
                value={reportDescription}
                onChange={(e) => setReportDescription(e.target.value)}
                placeholder="Uraikan secara objektif alasan pelanggaran yang ditemukan (minimal 10 karakter)."
                className="w-full rounded-lg border border-border-default bg-canvas p-3 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
              />
            </div>

            <button
              type="submit"
              disabled={
                reportBusy ||
                !context.can_submit_report ||
                (reportTargetType === "community_rating" && !selectedRatingId)
              }
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-10 sm:w-auto"
            >
              <Flag className="h-4 w-4" aria-hidden="true" />
              <span>{reportBusy ? "Mengirim Laporan..." : "Kirim Laporan"}</span>
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
