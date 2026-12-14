"use client";

import { ChevronLeft, ChevronRight, ClipboardCheck, RotateCcw, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { SubmissionStatusBadge } from "@/components/developer/submission/SubmissionStatusBadge";
import { IgrsAgeBadge } from "@/components/evaluator/IgrsAgeBadge";
import { FormAlert } from "@/components/ui/FormAlert";
import { parseBffError } from "@/lib/bff-error";
import {
  formatConfidencePercent,
  type EvaluatorQueueFilters,
  type EvaluatorQueueResponse,
  type EvaluatorQueueStatusFilter,
} from "@/lib/validators/evaluator";

const STATUS_OPTIONS: Array<{ value: EvaluatorQueueStatusFilter; label: string }> = [
  { value: "active", label: "Antrean Aktif (Siap & Sedang Ditinjau)" },
  { value: "waiting_for_review", label: "Menunggu Evaluator" },
  { value: "ai_unavailable", label: "Antrean Manual (AI Unavailable)" },
  { value: "under_evaluation", label: "Sedang Dievaluasi" },
  { value: "revision_required", label: "Perlu Revisi" },
  { value: "approved", label: "Disetujui / Terklasifikasi" },
  { value: "rejected", label: "Ditolak" },
  { value: "all", label: "Semua Pengajuan Non-Draft" },
];

export function EvaluatorQueuePanel({
  initialQueue,
  initialFilters,
}: {
  initialQueue: EvaluatorQueueResponse;
  initialFilters: EvaluatorQueueFilters;
}) {
  const [queue, setQueue] = useState<EvaluatorQueueResponse>(initialQueue);
  const [statusFilter, setStatusFilter] = useState<EvaluatorQueueStatusFilter>(
    initialFilters.status,
  );
  const [searchInput, setSearchInput] = useState(initialFilters.search);
  const [appliedSearch, setAppliedSearch] = useState(initialFilters.search);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [failedPage, setFailedPage] = useState<number>(initialFilters.page);
  const [isSessionExpired, setIsSessionExpired] = useState(false);

  async function loadQueue(
    nextStatus: EvaluatorQueueStatusFilter,
    nextSearch: string,
    nextPage: number,
  ) {
    const safePage = Math.max(1, nextPage);
    setIsLoading(true);
    setErrorMessage(null);
    setFailedPage(safePage);
    setIsSessionExpired(false);

    const query = new URLSearchParams();
    query.set("status", nextStatus);
    if (nextSearch.trim()) {
      query.set("search", nextSearch.trim());
    }
    query.set("page", String(safePage));
    query.set("per_page", String(initialFilters.per_page));

    if (typeof window !== "undefined") {
      const url = `/evaluator/queue?${query.toString()}`;
      window.history.replaceState(null, "", url);
    }

    try {
      const response = await fetch(`/api/evaluator/queue?${query.toString()}`);
      if (!response.ok) {
        if (response.status === 401) {
          setIsSessionExpired(true);
          setErrorMessage(
            "Sesi login Anda telah berakhir. Silakan masuk kembali.",
          );
          return;
        }
        const parsed = await parseBffError(response);
        setErrorMessage(parsed.message);
        return;
      }

      const payload = (await response.json()) as EvaluatorQueueResponse;
      setQueue(payload);
    } catch {
      setErrorMessage("Gagal terhubung ke server saat memuat antrean evaluasi.");
    } finally {
      setIsLoading(false);
    }
  }

  function handleStatusChange(nextStatus: EvaluatorQueueStatusFilter) {
    setStatusFilter(nextStatus);
    void loadQueue(nextStatus, appliedSearch, 1);
  }

  function handleSearchSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = searchInput.trim();
    setAppliedSearch(trimmed);
    void loadQueue(statusFilter, trimmed, 1);
  }

  function handleResetFilters() {
    setStatusFilter("active");
    setSearchInput("");
    setAppliedSearch("");
    void loadQueue("active", "", 1);
  }

  const hasActiveFilter = statusFilter !== "active" || appliedSearch !== "";

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-border-default bg-surface p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid flex-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="evaluator-queue-status"
                className="block text-xs font-semibold text-ink-secondary"
              >
                Filter Status Antrean
              </label>
              <select
                id="evaluator-queue-status"
                value={statusFilter}
                disabled={isLoading}
                onChange={(event) =>
                  handleStatusChange(
                    event.target.value as EvaluatorQueueStatusFilter,
                  )
                }
                className="min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-60"
              >
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <form onSubmit={handleSearchSubmit} className="space-y-1.5">
              <label
                htmlFor="evaluator-queue-search"
                className="block text-xs font-semibold text-ink-secondary"
              >
                Cari Judul Game atau Studio
              </label>
              <div className="flex gap-2">
                <input
                  id="evaluator-queue-search"
                  type="search"
                  value={searchInput}
                  disabled={isLoading}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Contoh: Pendekar Nusantara..."
                  className="min-h-11 sm:min-h-10 min-w-0 flex-1 rounded-lg border border-border-default bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={isLoading}
                  className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-60"
                >
                  <Search className="h-4 w-4" aria-hidden="true" />
                  <span>Cari</span>
                </button>
              </div>
            </form>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1 lg:justify-end">
            <span className="font-mono text-xs text-ink-secondary tabular-nums">
              Total: {queue.meta.total} pengajuan
            </span>
            {hasActiveFilter ? (
              <button
                type="button"
                disabled={isLoading}
                onClick={handleResetFilters}
                className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-lg border border-border-default bg-surface px-3 text-xs font-semibold text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset</span>
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {errorMessage ? (
        <div className="space-y-3 rounded-xl border border-border-default bg-surface p-5 shadow-xs">
          <FormAlert
            variant="danger"
            title="Gagal Memuat Antrean"
            message={errorMessage}
          />
          <div className="flex flex-wrap gap-2">
            {isSessionExpired ? (
              <Link
                href="/login?redirect=/evaluator/queue"
                className="inline-flex min-h-11 sm:min-h-10 items-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover"
              >
                Masuk Kembali
              </Link>
            ) : (
              <button
                type="button"
                onClick={() =>
                  void loadQueue(statusFilter, appliedSearch, failedPage)
                }
                className="inline-flex min-h-11 sm:min-h-10 items-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover"
              >
                Muat Ulang Antrean
              </button>
            )}
          </div>
        </div>
      ) : null}

      {isLoading ? (
        <div className="space-y-3" aria-label="Memuat antrean evaluasi">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-32 animate-pulse rounded-xl border border-border-default bg-surface"
            />
          ))}
        </div>
      ) : errorMessage ? null : queue.data.length === 0 ? (
        <section className="space-y-3 rounded-xl border border-border-default bg-surface p-8 text-center shadow-xs">
          <p className="text-base font-semibold text-ink">
            Tidak ada pengajuan di antrean untuk filter ini
          </p>
          <p className="text-sm text-ink-secondary">
            {hasActiveFilter || queue.meta.current_page > 1
              ? "Coba atur ulang filter status, kata kunci pencarian, atau kembali ke halaman pertama."
              : "Semua pengajuan yang memenuhi syarat telah ditinjau atau belum ada game baru yang dikirim."}
          </p>
          {hasActiveFilter || queue.meta.current_page > 1 ? (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {queue.meta.current_page > 1 ? (
                <button
                  type="button"
                  onClick={() => void loadQueue(statusFilter, appliedSearch, 1)}
                  className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg border border-border-default bg-surface px-4 text-sm font-semibold text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                >
                  Kembali ke Halaman 1
                </button>
              ) : null}
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
              >
                Reset Filter Antrean
              </button>
            </div>
          ) : null}
        </section>
      ) : (
        <div className="space-y-3">
          {queue.data.map((item) => (
            <article
              key={item.submission_id}
              className="flex flex-col justify-between gap-4 rounded-xl border border-border-default bg-surface p-4 shadow-xs sm:flex-row sm:items-center sm:p-5"
            >
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-base font-semibold text-ink">
                    {item.game?.title ?? `Pengajuan #${item.submission_id}`}
                  </h2>
                  <SubmissionStatusBadge status={item.status} />
                  {item.game?.official_age_category ? (
                    <IgrsAgeBadge code={item.game.official_age_category.code} />
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary">
                  <span>
                    Studio:{" "}
                    <strong className="font-semibold text-ink">
                      {item.studio?.studio_name ?? "Studio Tidak Tersedia"}
                    </strong>
                  </span>
                  <span className="font-mono tabular-nums">
                    v{item.version?.version_number ?? "1.0.0"} (#{item.submission_id})
                  </span>
                  {item.submitted_at ? (
                    <span className="font-mono tabular-nums">
                      Dikirim:{" "}
                      {new Date(item.submitted_at).toLocaleDateString("id-ID")}
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {item.ai_status === "completed" && item.ai_recommended_age_code ? (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-state-info/30 bg-state-info-bg px-2 py-0.5 font-medium text-state-info tabular-nums">
                      Pra-Rating AI: {item.ai_recommended_age_code} (Kepercayaan{" "}
                      {formatConfidencePercent(item.ai_confidence)})
                    </span>
                  ) : item.ai_status === "unavailable" || item.status === "ai_unavailable" ? (
                    <span className="inline-flex items-center rounded-md border border-state-warning/30 bg-state-warning-bg px-2 py-0.5 font-medium text-state-warning">
                      AI Tidak Tersedia — Perlu Tinjauan Manual Penuh
                    </span>
                  ) : null}

                  {item.assigned_evaluator ? (
                    <span className="inline-flex items-center rounded-md border border-border-default bg-subtle px-2 py-0.5 font-medium text-ink-secondary">
                      Ditinjau oleh: {item.assigned_evaluator.full_name}
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="flex shrink-0 items-center">
                <Link
                  href={`/evaluator/reviews/${item.submission_id}`}
                  className="inline-flex min-h-11 sm:min-h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:w-auto"
                >
                  <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Buka Workbench</span>
                </Link>
              </div>
            </article>
          ))}

          {queue.meta.last_page > 1 ? (
            <nav
              aria-label="Navigasi halaman antrean evaluator"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-default bg-surface px-4 py-3 shadow-xs"
            >
              <span className="font-mono text-xs text-ink-secondary tabular-nums">
                Halaman {queue.meta.current_page} dari {queue.meta.last_page}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={queue.meta.current_page <= 1 || isLoading}
                  onClick={() =>
                    void loadQueue(
                      statusFilter,
                      appliedSearch,
                      queue.meta.current_page - 1,
                    )
                  }
                  className="inline-flex min-h-11 sm:min-h-10 items-center gap-1 rounded-lg border border-border-default bg-surface px-3 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-50"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Sebelumnya</span>
                </button>
                <button
                  type="button"
                  disabled={
                    queue.meta.current_page >= queue.meta.last_page || isLoading
                  }
                  onClick={() =>
                    void loadQueue(
                      statusFilter,
                      appliedSearch,
                      queue.meta.current_page + 1,
                    )
                  }
                  className="inline-flex min-h-11 sm:min-h-10 items-center gap-1 rounded-lg border border-border-default bg-surface px-3 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-50"
                >
                  <span>Berikutnya</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </nav>
          ) : null}
        </div>
      )}
    </div>
  );
}
