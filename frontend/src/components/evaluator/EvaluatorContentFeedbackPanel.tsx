"use client";

import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  MessageSquareWarning,
  Search,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import { FormAlert } from "@/components/ui/FormAlert";
import { parseBffError } from "@/lib/bff-error";
import {
  CONTENT_FEEDBACK_STATUSES,
  CONTENT_FEEDBACK_STATUS_LABELS,
  CONTENT_FEEDBACK_TYPE_LABELS,
  SUGGESTED_SEVERITY_LABELS,
  translateCommunityFeedbackError,
  updateContentFeedbackStatusSchema,
  type ContentFeedbackItem,
  type ContentFeedbackStatus,
  type EvaluatorContentFeedbacksResponse,
} from "@/lib/validators/community-feedback";

const STATUS_FILTERS: Array<{
  value: "all" | ContentFeedbackStatus;
  label: string;
}> = [
  { value: "all", label: "Semua Status" },
  ...CONTENT_FEEDBACK_STATUSES.map((st) => ({
    value: st,
    label: CONTENT_FEEDBACK_STATUS_LABELS[st],
  })),
];

export function EvaluatorContentFeedbackPanel({
  initialFeedbacks,
  initialStatus = "all",
}: {
  initialFeedbacks: EvaluatorContentFeedbacksResponse;
  initialStatus?: string;
}) {
  const [response, setResponse] =
    useState<EvaluatorContentFeedbacksResponse>(initialFeedbacks);
  const [statusFilter, setStatusFilter] = useState<string>(initialStatus);
  const [searchInput, setSearchInput] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(
    initialFeedbacks.data[0]?.id ?? null,
  );
  const [resolutionNotes, setResolutionNotes] = useState<string>(
    initialFeedbacks.data[0]?.resolution_notes ?? "",
  );
  const [loadingList, setLoadingList] = useState(false);
  const [mutating, setMutating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const selectedItem: ContentFeedbackItem | null =
    response.data.find((item) => item.id === selectedId) ??
    response.data[0] ??
    null;

  const isTerminal =
    selectedItem?.status === "actioned" || selectedItem?.status === "dismissed";

  async function fetchFeedbacks(
    nextStatus: string,
    nextSearch: string,
    page: number,
  ) {
    setLoadingList(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams();
      qs.set("status", nextStatus);
      if (nextSearch.trim()) qs.set("search", nextSearch.trim());
      qs.set("page", String(page));
      qs.set("per_page", "15");

      const res = await fetch(`/api/evaluator/content-feedbacks?${qs.toString()}`);
      if (!res.ok) {
        const err = await parseBffError(res);
        setErrorMsg(translateCommunityFeedbackError(err.code, err.message));
        return;
      }
      const payload = (await res.json()) as EvaluatorContentFeedbacksResponse;
      setResponse(payload);
      const nextSelected =
        payload.data.find((x) => x.id === selectedId) ?? payload.data[0] ?? null;
      setSelectedId(nextSelected?.id ?? null);
      setResolutionNotes(nextSelected?.resolution_notes ?? "");
    } catch {
      setErrorMsg("Gagal memuat daftar masukan konten dari server.");
    } finally {
      setLoadingList(false);
    }
  }

  function handleSelect(item: ContentFeedbackItem) {
    setSelectedId(item.id);
    setResolutionNotes(item.resolution_notes ?? "");
    setErrorMsg(null);
    setSuccessMsg(null);
  }

  async function handleTransition(
    targetStatus: "reviewed" | "actioned" | "dismissed",
  ) {
    if (!selectedItem) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const parsed = updateContentFeedbackStatusSchema.safeParse({
      status: targetStatus,
      resolution_notes: resolutionNotes,
    });
    if (!parsed.success) {
      const firstErr =
        Object.values(parsed.error.flatten().fieldErrors).flat()[0] ??
        "Catatan resolusi tidak memenuhi syarat.";
      setErrorMsg(firstErr);
      return;
    }

    setMutating(true);
    try {
      const res = await fetch(
        `/api/evaluator/content-feedbacks/${selectedItem.id}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(parsed.data),
        },
      );
      if (!res.ok) {
        const err = await parseBffError(res);
        setErrorMsg(translateCommunityFeedbackError(err.code, err.message));
        return;
      }
      const json = (await res.json()) as {
        message?: string;
        data?: ContentFeedbackItem;
      };
      if (json.data) {
        setResponse((prev) => ({
          ...prev,
          data: prev.data.map((row) =>
            row.id === json.data!.id ? json.data! : row,
          ),
        }));
        setResolutionNotes(json.data.resolution_notes ?? "");
      }
      setSuccessMsg(
        json.message ?? "Status masukan konten berhasil diperbarui.",
      );
    } catch {
      setErrorMsg("Gagal memperbarui status masukan konten.");
    } finally {
      setMutating(false);
    }
  }

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-col gap-3 rounded-xl border border-border-default bg-surface p-4 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-1">
          <label
            htmlFor="eval-fb-status-filter"
            className="block text-xs font-semibold text-ink-secondary"
          >
            Filter Status
          </label>
          <select
            id="eval-fb-status-filter"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              void fetchFeedbacks(e.target.value, searchInput, 1);
            }}
            className="min-h-11 w-full rounded-lg border border-border-default bg-canvas px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10"
          >
            {STATUS_FILTERS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void fetchFeedbacks(statusFilter, searchInput, 1);
          }}
          className="flex flex-1 gap-2"
        >
          <div className="min-w-0 flex-1 space-y-1">
            <label
              htmlFor="eval-fb-search"
              className="block text-xs font-semibold text-ink-secondary"
            >
              Cari Game atau Deskripsi
            </label>
            <input
              id="eval-fb-search"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Judul game atau kata kunci..."
              className="min-h-11 w-full rounded-lg border border-border-default bg-canvas px-3 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10"
            />
          </div>
          <button
            type="submit"
            disabled={loadingList}
            className="mt-auto inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>Cari</span>
          </button>
        </form>
      </div>

      {errorMsg ? <FormAlert variant="danger" message={errorMsg} /> : null}
      {successMsg ? <FormAlert variant="success" message={successMsg} /> : null}

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="min-w-0 space-y-2.5 lg:col-span-5">
          {loadingList ? (
            <div className="space-y-2.5" aria-busy="true">
              <div className="h-24 animate-pulse rounded-xl bg-surface" />
              <div className="h-24 animate-pulse rounded-xl bg-surface" />
            </div>
          ) : response.data.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border-default bg-surface p-6 text-center text-sm text-ink-muted">
              Tidak ada masukan konten yang cocok dengan filter saat ini.
            </div>
          ) : (
            response.data.map((item) => {
              const isSelected = selectedItem?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item)}
                  className={`min-h-11 w-full min-w-0 rounded-xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary ${
                    isSelected
                      ? "border-brand-primary bg-brand-primary/5 shadow-xs"
                      : "border-border-default bg-surface hover:bg-subtle/60"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-brand-primary tabular-nums">
                      #{item.id} • {item.game?.title ?? "Game IGRS"}
                    </span>
                    <span className="rounded-full border border-border-default bg-canvas px-2 py-0.5 text-xs font-semibold text-ink">
                      {CONTENT_FEEDBACK_STATUS_LABELS[item.status]}
                    </span>
                  </div>
                  <p className="mt-1.5 break-words text-sm font-semibold text-ink">
                    {item.description}
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    {CONTENT_FEEDBACK_TYPE_LABELS[item.feedback_type]}
                  </p>
                </button>
              );
            })
          )}

          {response.meta.last_page > 1 ? (
            <div className="flex items-center justify-between gap-2 pt-2">
              <button
                type="button"
                disabled={response.meta.current_page <= 1 || loadingList}
                onClick={() =>
                  void fetchFeedbacks(
                    statusFilter,
                    searchInput,
                    response.meta.current_page - 1,
                  )
                }
                className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-border-default bg-surface px-3 text-xs font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-50 sm:min-h-10"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span>Sebelumnya</span>
              </button>
              <span className="text-xs text-ink-secondary tabular-nums">
                {response.meta.current_page} / {response.meta.last_page}
              </span>
              <button
                type="button"
                disabled={
                  response.meta.current_page >= response.meta.last_page ||
                  loadingList
                }
                onClick={() =>
                  void fetchFeedbacks(
                    statusFilter,
                    searchInput,
                    response.meta.current_page + 1,
                  )
                }
                className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-border-default bg-surface px-3 text-xs font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-50 sm:min-h-10"
              >
                <span>Berikutnya</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </div>

        <section className="min-w-0 rounded-xl border border-border-default bg-surface p-5 shadow-xs lg:col-span-7">
          {!selectedItem ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-sm text-ink-muted">
              <MessageSquareWarning className="h-7 w-7" aria-hidden="true" />
              <p>Pilih satu masukan konten untuk meninjau detailnya.</p>
            </div>
          ) : (
            <div className="min-w-0 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border-default pb-3">
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-brand-primary tabular-nums">
                    Masukan #{selectedItem.id} • Versi{" "}
                    {selectedItem.game_version?.version_number ?? "Terbit"}
                  </p>
                  <h2 className="break-words text-lg font-bold text-ink">
                    {selectedItem.game?.title ?? "Game IGRS"}
                  </h2>
                </div>
                <span className="rounded-full border border-border-default bg-canvas px-3 py-1 text-xs font-bold text-ink">
                  {CONTENT_FEEDBACK_STATUS_LABELS[selectedItem.status]}
                </span>
              </div>

              <dl className="grid gap-3 rounded-xl border border-border-default bg-canvas p-4 text-xs sm:grid-cols-2">
                <div className="min-w-0">
                  <dt className="font-semibold text-ink-muted">Jenis Masukan</dt>
                  <dd className="mt-0.5 break-words font-semibold text-ink">
                    {CONTENT_FEEDBACK_TYPE_LABELS[selectedItem.feedback_type]}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="font-semibold text-ink-muted">Pengirim</dt>
                  <dd className="mt-0.5 break-words font-semibold text-ink">
                    {selectedItem.reporter
                      ? `${selectedItem.reporter.full_name} (@${selectedItem.reporter.username})`
                      : "Pengguna Komunitas"}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="font-semibold text-ink-muted">Indikator Terkait</dt>
                  <dd className="mt-0.5 break-words text-ink">
                    {selectedItem.indicator
                      ? `${selectedItem.indicator.name} (${selectedItem.indicator.code})`
                      : "Umum"}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="font-semibold text-ink-muted">Usulan Keparahan</dt>
                  <dd className="mt-0.5 text-ink">
                    {selectedItem.suggested_severity
                      ? SUGGESTED_SEVERITY_LABELS[selectedItem.suggested_severity]
                      : "Tidak disebutkan"}
                  </dd>
                </div>
              </dl>

              <div className="min-w-0 space-y-1.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Deskripsi Detail Pemain
                </h3>
                <p className="break-words whitespace-pre-line rounded-xl border border-border-default bg-canvas p-3.5 text-sm leading-relaxed text-ink">
                  {selectedItem.description}
                </p>
                {selectedItem.evidence_note ? (
                  <p className="break-words text-xs text-ink-secondary">
                    <span className="font-semibold">Catatan Bukti:</span>{" "}
                    {selectedItem.evidence_note}
                  </p>
                ) : null}
              </div>

              <div className="space-y-2 border-t border-border-default pt-4">
                <label
                  htmlFor="eval-resolution-notes"
                  className="block text-sm font-semibold text-ink"
                >
                  Catatan Resolusi Evaluator
                </label>
                <textarea
                  id="eval-resolution-notes"
                  rows={3}
                  disabled={isTerminal || mutating}
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="Wajib minimal 5 karakter untuk status Ditindaklanjuti atau Ditolak."
                  className="w-full rounded-lg border border-border-default bg-canvas p-3 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-60"
                />

                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    disabled={
                      mutating ||
                      isTerminal ||
                      selectedItem.status === "reviewed"
                    }
                    onClick={() => void handleTransition("reviewed")}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border-default bg-canvas px-3.5 text-xs font-semibold text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-10"
                  >
                    <Clock className="h-4 w-4" aria-hidden="true" />
                    <span>Tandai Sedang Ditinjau</span>
                  </button>

                  <button
                    type="button"
                    disabled={mutating || isTerminal}
                    onClick={() => void handleTransition("actioned")}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-brand-primary px-4 text-xs font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-10"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Tindak Lanjuti</span>
                  </button>

                  <button
                    type="button"
                    disabled={mutating || isTerminal}
                    onClick={() => void handleTransition("dismissed")}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-state-danger/40 bg-state-danger-bg px-3.5 text-xs font-semibold text-state-danger transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-10"
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Tolak Masukan</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
