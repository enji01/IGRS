"use client";

import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Search,
  Trash2,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import { AvatarBadge } from "@/components/ui/AvatarBadge";
import { FormAlert } from "@/components/ui/FormAlert";
import { parseBffError } from "@/lib/bff-error";
import {
  COMMUNITY_REPORT_ACTION_LABELS,
  COMMUNITY_REPORT_REASON_LABELS,
  COMMUNITY_REPORT_STATUSES,
  COMMUNITY_REPORT_STATUS_LABELS,
  COMMUNITY_REPORT_TARGET_LABELS,
  resolveCommunityReportSchema,
  translateCommunityFeedbackError,
  type AdminReportsResponse,
  type CommunityReportActionTaken,
  type CommunityReportItem,
  type CommunityReportStatus,
} from "@/lib/validators/community-feedback";

const REPORT_STATUS_FILTERS: Array<{
  value: "all" | CommunityReportStatus;
  label: string;
}> = [
  { value: "all", label: "Semua Status" },
  ...COMMUNITY_REPORT_STATUSES.map((st) => ({
    value: st,
    label: COMMUNITY_REPORT_STATUS_LABELS[st],
  })),
];

export function AdminReportsPanel({
  initialReports,
  initialStatus = "all",
}: {
  initialReports: AdminReportsResponse;
  currentAdminId?: number;
  initialStatus?: string;
}) {
  const [response, setResponse] = useState<AdminReportsResponse>(initialReports);
  const [statusFilter, setStatusFilter] = useState<string>(initialStatus);
  const [targetTypeFilter, setTargetTypeFilter] = useState<string>("all");
  const [searchInput, setSearchInput] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(
    initialReports.data[0]?.id ?? null,
  );
  const [resolutionNotes, setResolutionNotes] = useState<string>(
    initialReports.data[0]?.resolution_notes ?? "",
  );
  const [removeReview, setRemoveReview] = useState(false);
  const [warningIssued, setWarningIssued] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [mutating, setMutating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const selectedReport: CommunityReportItem | null =
    response.data.find((r) => r.id === selectedId) ?? response.data[0] ?? null;

  const isTerminal =
    selectedReport?.status === "resolved" ||
    selectedReport?.status === "dismissed";

  async function fetchReports(
    nextStatus: string,
    nextTarget: string,
    nextSearch: string,
    page: number,
  ) {
    setLoadingList(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams();
      qs.set("status", nextStatus);
      qs.set("target_type", nextTarget);
      if (nextSearch.trim()) qs.set("search", nextSearch.trim());
      qs.set("page", String(page));
      qs.set("per_page", "15");

      const res = await fetch(`/api/admin/reports?${qs.toString()}`);
      if (!res.ok) {
        const err = await parseBffError(res);
        setErrorMsg(translateCommunityFeedbackError(err.code, err.message));
        return;
      }
      const payload = (await res.json()) as AdminReportsResponse;
      setResponse(payload);
      const nextSel =
        payload.data.find((x) => x.id === selectedId) ?? payload.data[0] ?? null;
      setSelectedId(nextSel?.id ?? null);
      setResolutionNotes(nextSel?.resolution_notes ?? "");
      setRemoveReview(false);
      setWarningIssued(false);
    } catch {
      setErrorMsg("Gagal memuat daftar laporan komunitas.");
    } finally {
      setLoadingList(false);
    }
  }

  function handleSelect(item: CommunityReportItem) {
    setSelectedId(item.id);
    setResolutionNotes(item.resolution_notes ?? "");
    setRemoveReview(false);
    setWarningIssued(false);
    setErrorMsg(null);
    setSuccessMsg(null);
  }

  async function handleModerate(
    targetStatus: "in_review" | "resolved" | "dismissed",
  ) {
    if (!selectedReport) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const actionTaken: CommunityReportActionTaken | undefined =
      targetStatus === "resolved"
        ? removeReview
          ? "review_removed"
          : warningIssued
            ? "warning_issued"
            : "none"
        : undefined;

    const candidate = {
      status: targetStatus,
      resolution_notes: resolutionNotes,
      remove_reported_review:
        targetStatus === "resolved" && removeReview ? true : undefined,
      action_taken: actionTaken,
    };

    const parsed = resolveCommunityReportSchema.safeParse(candidate);
    if (!parsed.success) {
      const firstErr =
        Object.values(parsed.error.flatten().fieldErrors).flat()[0] ??
        "Periksa catatan resolusi dan opsi tindakan moderasi.";
      setErrorMsg(firstErr);
      return;
    }

    setMutating(true);
    try {
      const res = await fetch(`/api/admin/reports/${selectedReport.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      if (!res.ok) {
        const err = await parseBffError(res);
        setErrorMsg(translateCommunityFeedbackError(err.code, err.message));
        return;
      }
      const json = (await res.json()) as {
        message?: string;
        data?: CommunityReportItem;
      };
      if (json.data) {
        const oldStatus = selectedReport.status;
        const newStatus = json.data.status;
        setResponse((prev) => {
          const nextCounts = { ...prev.counts };
          if (oldStatus !== newStatus) {
            nextCounts[oldStatus] = Math.max(0, (nextCounts[oldStatus] ?? 0) - 1);
            nextCounts[newStatus] = (nextCounts[newStatus] ?? 0) + 1;
          }
          return {
            ...prev,
            counts: nextCounts,
            data: prev.data.map((row) =>
              row.id === json.data!.id ? json.data! : row,
            ),
          };
        });
        setResolutionNotes(json.data.resolution_notes ?? "");
        setRemoveReview(false);
        setWarningIssued(false);
      }
      setSuccessMsg(
        json.message ?? "Status laporan komunitas berhasil diperbarui.",
      );
    } catch {
      setErrorMsg("Gagal memperbarui moderasi laporan komunitas.");
    } finally {
      setMutating(false);
    }
  }

  return (
    <div className="min-w-0 space-y-5">
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-border-default bg-surface p-3.5">
          <p className="text-xs font-medium text-ink-muted">Terbuka</p>
          <p className="mt-1 text-xl font-bold text-ink tabular-nums">
            {response.counts.open}
          </p>
        </div>
        <div className="rounded-xl border border-border-default bg-surface p-3.5">
          <p className="text-xs font-medium text-ink-muted">Sedang Ditinjau</p>
          <p className="mt-1 text-xl font-bold text-ink tabular-nums">
            {response.counts.in_review}
          </p>
        </div>
        <div className="rounded-xl border border-border-default bg-surface p-3.5">
          <p className="text-xs font-medium text-ink-muted">Diselesaikan</p>
          <p className="mt-1 text-xl font-bold text-ink tabular-nums">
            {response.counts.resolved}
          </p>
        </div>
        <div className="rounded-xl border border-border-default bg-surface p-3.5">
          <p className="text-xs font-medium text-ink-muted">Ditolak</p>
          <p className="mt-1 text-xl font-bold text-ink tabular-nums">
            {response.counts.dismissed}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-border-default bg-surface p-4 lg:flex-row lg:items-end">
        <div className="flex-1 space-y-1">
          <label
            htmlFor="admin-report-status"
            className="block text-xs font-semibold text-ink-secondary"
          >
            Status Laporan
          </label>
          <select
            id="admin-report-status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              void fetchReports(
                e.target.value,
                targetTypeFilter,
                searchInput,
                1,
              );
            }}
            className="min-h-11 w-full rounded-lg border border-border-default bg-canvas px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10"
          >
            {REPORT_STATUS_FILTERS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 space-y-1">
          <label
            htmlFor="admin-report-target"
            className="block text-xs font-semibold text-ink-secondary"
          >
            Tipe Target
          </label>
          <select
            id="admin-report-target"
            value={targetTypeFilter}
            onChange={(e) => {
              setTargetTypeFilter(e.target.value);
              void fetchReports(statusFilter, e.target.value, searchInput, 1);
            }}
            className="min-h-11 w-full rounded-lg border border-border-default bg-canvas px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10"
          >
            <option value="all">Semua Target</option>
            <option value="community_rating">Ulasan Pengguna</option>
            <option value="game">Halaman Game</option>
          </select>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void fetchReports(statusFilter, targetTypeFilter, searchInput, 1);
          }}
          className="flex flex-1 gap-2"
        >
          <div className="min-w-0 flex-1 space-y-1">
            <label
              htmlFor="admin-report-search"
              className="block text-xs font-semibold text-ink-secondary"
            >
              Cari Game atau Laporan
            </label>
            <input
              id="admin-report-search"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Judul game atau deskripsi..."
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
              Tidak ada laporan komunitas yang cocok dengan filter saat ini.
            </div>
          ) : (
            response.data.map((item) => {
              const isSelected = selectedReport?.id === item.id;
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
                      #{item.id} • {COMMUNITY_REPORT_TARGET_LABELS[item.target_type]}
                    </span>
                    <span className="rounded-full border border-border-default bg-canvas px-2 py-0.5 text-xs font-semibold text-ink">
                      {COMMUNITY_REPORT_STATUS_LABELS[item.status]}
                    </span>
                  </div>
                  <p className="mt-1 break-words text-sm font-semibold text-ink">
                    {item.game?.title ?? "Game IGRS"} —{" "}
                    {COMMUNITY_REPORT_REASON_LABELS[item.reason_category]}
                  </p>
                  <p className="mt-1 line-clamp-2 break-words text-xs text-ink-secondary">
                    {item.description}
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
                  void fetchReports(
                    statusFilter,
                    targetTypeFilter,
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
                  void fetchReports(
                    statusFilter,
                    targetTypeFilter,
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
          {!selectedReport ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-sm text-ink-muted">
              <Flag className="h-7 w-7" aria-hidden="true" />
              <p>Pilih satu laporan komunitas untuk memoderasi.</p>
            </div>
          ) : (
            <div className="min-w-0 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border-default pb-3">
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-brand-primary tabular-nums">
                    Laporan #{selectedReport.id} •{" "}
                    {COMMUNITY_REPORT_TARGET_LABELS[selectedReport.target_type]}
                  </p>
                  <h2 className="break-words text-lg font-bold text-ink">
                    {selectedReport.game?.title ?? "Game IGRS"} —{" "}
                    {COMMUNITY_REPORT_REASON_LABELS[selectedReport.reason_category]}
                  </h2>
                </div>
                <span className="rounded-full border border-border-default bg-canvas px-3 py-1 text-xs font-bold text-ink">
                  {COMMUNITY_REPORT_STATUS_LABELS[selectedReport.status]}
                </span>
              </div>

              <div className="min-w-0 space-y-1.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Deskripsi Pelapor (
                  {selectedReport.reporter
                    ? `@${selectedReport.reporter.username}`
                    : "Pengguna"}
                  )
                </h3>
                <p className="break-words whitespace-pre-line rounded-xl border border-border-default bg-canvas p-3.5 text-sm leading-relaxed text-ink">
                  {selectedReport.description}
                </p>
              </div>

              {selectedReport.target_type === "community_rating" ? (
                <div className="min-w-0 space-y-2 rounded-xl border border-border-default bg-canvas p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted tabular-nums">
                    Ulasan Terlapor (#{selectedReport.target_id})
                  </h3>
                  {selectedReport.reported_rating ? (
                    <div className="min-w-0 space-y-2">
                      <div className="flex items-center gap-2.5">
                        <AvatarBadge
                          fullName={
                            selectedReport.reported_rating.reviewer?.full_name ??
                            "Pengguna"
                          }
                          profilePicture={
                            selectedReport.reported_rating.reviewer
                              ?.profile_picture
                          }
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-ink">
                            {selectedReport.reported_rating.reviewer
                              ?.full_name ?? "Pengguna"}
                          </p>
                          <p className="text-xs text-ink-muted tabular-nums">
                            @
                            {selectedReport.reported_rating.reviewer
                              ?.username ?? "user"}{" "}
                            • Skor{" "}
                            {selectedReport.reported_rating.overall_rating.toFixed(
                              1,
                            )}
                          </p>
                        </div>
                      </div>
                      {selectedReport.reported_rating.review_title ? (
                        <p className="break-words text-sm font-bold text-ink">
                          {selectedReport.reported_rating.review_title}
                        </p>
                      ) : null}
                      {selectedReport.reported_rating.review_body ? (
                        <p className="break-words text-xs leading-relaxed text-ink-secondary">
                          {selectedReport.reported_rating.review_body}
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <p className="text-xs italic text-ink-muted">
                      Ulasan terlapor sudah disembunyikan/dihapus oleh moderator.
                    </p>
                  )}
                </div>
              ) : null}

              {selectedReport.action_taken ? (
                <p className="text-xs font-semibold text-ink">
                  Tindakan Tercatat:{" "}
                  {COMMUNITY_REPORT_ACTION_LABELS[
                    selectedReport.action_taken as CommunityReportActionTaken
                  ] ?? selectedReport.action_taken}
                </p>
              ) : null}

              <div className="space-y-3 border-t border-border-default pt-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="admin-report-resolution-notes"
                    className="block text-sm font-semibold text-ink"
                  >
                    Catatan Resolusi Moderator
                  </label>
                  <textarea
                    id="admin-report-resolution-notes"
                    rows={3}
                    disabled={isTerminal || mutating}
                    value={resolutionNotes}
                    onChange={(e) => setResolutionNotes(e.target.value)}
                    placeholder="Wajib minimal 5 karakter untuk menyelesaikan atau menolak laporan."
                    className="w-full rounded-lg border border-border-default bg-canvas p-3 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-60"
                  />
                </div>

                {!isTerminal &&
                selectedReport.target_type === "community_rating" &&
                selectedReport.reported_rating ? (
                  <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-state-danger/30 bg-state-danger-bg px-3.5 py-2 text-xs font-semibold text-state-danger sm:min-h-10">
                    <input
                      type="checkbox"
                      checked={removeReview}
                      disabled={mutating}
                      onChange={(e) => {
                        setRemoveReview(e.target.checked);
                        if (e.target.checked) setWarningIssued(false);
                      }}
                      className="h-4 w-4 rounded border-border-default"
                    />
                    <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Hapus ulasan terlapor (Soft Delete)</span>
                  </label>
                ) : null}

                {!isTerminal && !removeReview ? (
                  <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-border-default bg-canvas px-3.5 py-2 text-xs font-medium text-ink sm:min-h-10">
                    <input
                      type="checkbox"
                      checked={warningIssued}
                      disabled={mutating}
                      onChange={(e) => setWarningIssued(e.target.checked)}
                      className="h-4 w-4 rounded border-border-default"
                    />
                    <span>Terbitkan catatan peringatan resmi saat diselesaikan</span>
                  </label>
                ) : null}

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={
                      mutating ||
                      isTerminal ||
                      selectedReport.status === "in_review" ||
                      removeReview ||
                      warningIssued
                    }
                    onClick={() => void handleModerate("in_review")}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border-default bg-canvas px-3.5 text-xs font-semibold text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-10"
                  >
                    <Clock className="h-4 w-4" aria-hidden="true" />
                    <span>Tandai Sedang Ditinjau</span>
                  </button>

                  <button
                    type="button"
                    disabled={mutating || isTerminal}
                    onClick={() => void handleModerate("resolved")}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-brand-primary px-4 text-xs font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-10"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Selesaikan Laporan</span>
                  </button>

                  <button
                    type="button"
                    disabled={mutating || isTerminal || removeReview || warningIssued}
                    onClick={() => void handleModerate("dismissed")}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-state-danger/40 bg-state-danger-bg px-3.5 text-xs font-semibold text-state-danger transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-10"
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Tolak Laporan</span>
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
