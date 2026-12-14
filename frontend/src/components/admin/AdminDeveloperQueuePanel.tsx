"use client";

import {
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { RejectDeveloperModal } from "@/components/admin/RejectDeveloperModal";
import { VerificationStatusBadge } from "@/components/developer/VerificationStatusBadge";
import { FormAlert } from "@/components/ui/FormAlert";
import { parseBffError } from "@/lib/bff-error";
import { sanitizeExternalHttpUrl } from "@/lib/external-url";
import type {
  AdminDeveloperQueueResponse,
  AdminQueueStatusFilter,
  DeveloperProfile,
} from "@/lib/validators/developer";

interface AdminDeveloperQueuePanelProps {
  initialQueue: AdminDeveloperQueueResponse;
  currentAdminId: number;
}

const STATUS_TABS: { value: AdminQueueStatusFilter; label: string }[] = [
  { value: "pending", label: "Menunggu" },
  { value: "verified", label: "Terverifikasi" },
  { value: "rejected", label: "Ditolak" },
  { value: "all", label: "Semua" },
];

export function AdminDeveloperQueuePanel({
  initialQueue,
  currentAdminId,
}: AdminDeveloperQueuePanelProps) {
  const router = useRouter();
  const [items, setItems] = useState<DeveloperProfile[]>(initialQueue.data);
  const [meta, setMeta] = useState(initialQueue.meta);
  const [statusFilter, setStatusFilter] =
    useState<AdminQueueStatusFilter>("pending");
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(initialQueue.meta.current_page || 1);

  const [isLoadingQueue, setIsLoadingQueue] = useState(false);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [queueSessionExpired, setQueueSessionExpired] = useState(false);
  const [mutatingId, setMutatingId] = useState<number | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    variant: "success" | "danger";
    message: string;
    sessionExpired?: boolean;
  } | null>(null);
  const [rejectTarget, setRejectTarget] = useState<DeveloperProfile | null>(
    null,
  );

  const abortRef = useRef<AbortController | null>(null);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mutatingIdRef = useRef<number | null>(null);
  const feedbackRef = useRef<HTMLDivElement | null>(null);

  function updateMutatingId(nextId: number | null) {
    mutatingIdRef.current = nextId;
    setMutatingId(nextId);
  }

  function clearPendingSearchTimer() {
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
      searchDebounceRef.current = null;
    }
  }

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (searchDebounceRef.current) {
        clearTimeout(searchDebounceRef.current);
      }
    };
  }, []);

  async function fetchQueue(
    nextStatus: AdminQueueStatusFilter,
    nextSearch: string,
    nextPage: number,
  ) {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoadingQueue(true);
    setQueueError(null);
    setQueueSessionExpired(false);

    const query = new URLSearchParams({
      verification_status: nextStatus,
      page: String(nextPage),
    });
    if (nextSearch.trim() !== "") {
      query.set("search", nextSearch.trim());
    }

    try {
      const response = await fetch(`/api/admin/developers?${query.toString()}`, {
        method: "GET",
        signal: controller.signal,
      });

      if (!response.ok) {
        if (response.status === 401) {
          setQueueSessionExpired(true);
          setQueueError(
            "Sesi login Anda telah berakhir. Silakan masuk kembali untuk melanjutkan.",
          );
          return;
        }
        const bffError = await parseBffError(response);
        setQueueError(bffError.message);
        return;
      }

      const payload = (await response.json()) as AdminDeveloperQueueResponse;
      if (
        payload.data.length === 0 &&
        nextPage > 1 &&
        payload.meta.last_page < nextPage
      ) {
        const clampedPage = Math.max(1, payload.meta.last_page);
        setPage(clampedPage);
        await fetchQueue(nextStatus, nextSearch, clampedPage);
        return;
      }

      setItems(payload.data);
      setMeta(payload.meta);
      setPage(payload.meta.current_page);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        return;
      }
      setQueueError(
        "Gagal memuat daftar antrean verifikasi studio. Silakan coba lagi.",
      );
    } finally {
      if (abortRef.current === controller) {
        setIsLoadingQueue(false);
      }
    }
  }

  function handleTabChange(nextStatus: AdminQueueStatusFilter) {
    if (mutatingIdRef.current !== null) {
      return;
    }
    clearPendingSearchTimer();
    setStatusFilter(nextStatus);
    setPage(1);
    setActionFeedback(null);
    void fetchQueue(nextStatus, appliedSearch, 1);
  }

  function handleSearchChange(value: string) {
    setSearchInput(value);
    clearPendingSearchTimer();
    searchDebounceRef.current = setTimeout(() => {
      if (mutatingIdRef.current !== null) {
        return;
      }
      const trimmed = value.trim();
      setAppliedSearch(trimmed);
      setPage(1);
      void fetchQueue(statusFilter, trimmed, 1);
    }, 300);
  }

  function handleResetFilters() {
    if (mutatingIdRef.current !== null) {
      return;
    }
    clearPendingSearchTimer();
    setStatusFilter("pending");
    setSearchInput("");
    setAppliedSearch("");
    setPage(1);
    setActionFeedback(null);
    void fetchQueue("pending", "", 1);
  }

  async function applyPostMutationSync(
    updatedProfile: DeveloperProfile,
    successMsg: string,
  ) {
    const remainingCount =
      statusFilter !== "all"
        ? items.filter((item) => item.id !== updatedProfile.id).length
        : items.length;

    setItems((prev) =>
      statusFilter !== "all"
        ? prev.filter((item) => item.id !== updatedProfile.id)
        : prev.map((item) =>
            item.id === updatedProfile.id ? updatedProfile : item,
          ),
    );
    setActionFeedback({ variant: "success", message: successMsg });

    const nextPage =
      statusFilter !== "all" && remainingCount === 0 && page > 1
        ? page - 1
        : page;
    setPage(nextPage);

    await fetchQueue(statusFilter, appliedSearch, nextPage);
    router.refresh();
  }

  async function handleApprove(profile: DeveloperProfile) {
    if (mutatingIdRef.current !== null || profile.user_id === currentAdminId) {
      return;
    }

    clearPendingSearchTimer();
    updateMutatingId(profile.id);
    setActionFeedback(null);

    try {
      const response = await fetch(
        `/api/admin/developers/${profile.id}/verification`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ verification_status: "verified" }),
        },
      );

      if (!response.ok) {
        if (response.status === 401) {
          setActionFeedback({
            variant: "danger",
            message:
              "Sesi login Anda telah berakhir. Silakan masuk kembali untuk melanjutkan.",
            sessionExpired: true,
          });
          return;
        }
        const bffError = await parseBffError(response);
        setActionFeedback({ variant: "danger", message: bffError.message });
        return;
      }

      const payload = (await response.json().catch(() => ({}))) as {
        message?: string;
        data?: DeveloperProfile;
      };
      const updated = payload.data ?? {
        ...profile,
        verification_status: "verified" as const,
      };
      await applyPostMutationSync(
        updated,
        payload.message ??
          `Studio "${profile.studio_name}" berhasil diverifikasi.`,
      );
    } catch {
      setActionFeedback({
        variant: "danger",
        message: "Terjadi gangguan jaringan saat menyetujui studio.",
      });
    } finally {
      updateMutatingId(null);
    }
  }

  const isQueueLocked = mutatingId !== null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 rounded-xl border border-border-default bg-surface p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="tablist"
            aria-label="Filter status verifikasi studio"
            className="flex flex-wrap gap-2"
          >
            {STATUS_TABS.map((tab) => {
              const isSelected = statusFilter === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  disabled={isQueueLocked}
                  onClick={() => handleTabChange(tab.value)}
                  className={`inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg px-3.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-50 ${
                    isSelected
                      ? "bg-brand-primary text-white"
                      : "border border-border-default bg-surface text-ink-secondary hover:bg-subtle hover:text-ink"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              maxLength={100}
              aria-label="Cari studio atau pemohon"
              disabled={isQueueLocked}
              value={searchInput}
              onChange={(event) => handleSearchChange(event.target.value)}
              placeholder="Cari nama studio atau email..."
              className="min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface pr-3.5 pl-9 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:bg-subtle"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-default pt-3 text-xs text-ink-secondary">
          <span>
            Total entri:{" "}
            <strong className="font-mono font-semibold text-ink tabular-nums">
              {meta.total}
            </strong>
          </span>
          <span className="font-mono tabular-nums">
            Halaman {meta.current_page} dari {meta.last_page}
          </span>
        </div>
      </div>

      {actionFeedback ? (
        <div
          ref={feedbackRef}
          tabIndex={-1}
          className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        >
          <FormAlert
            variant={actionFeedback.variant}
            message={actionFeedback.message}
          >
            {actionFeedback.sessionExpired ? (
              <div>
                <Link
                  href="/login?redirect=/admin/developers"
                  className="inline-flex min-h-10 items-center rounded-lg bg-brand-primary px-3.5 text-sm font-semibold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                >
                  Masuk Ulang
                </Link>
              </div>
            ) : null}
          </FormAlert>
        </div>
      ) : null}

      {queueError ? (
        <div className="space-y-3 rounded-xl border border-border-default bg-surface p-5">
          <FormAlert variant="danger" message={queueError}>
            {queueSessionExpired ? (
              <div>
                <Link
                  href="/login?redirect=/admin/developers"
                  className="inline-flex min-h-10 items-center rounded-lg bg-brand-primary px-3.5 text-sm font-semibold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                >
                  Masuk Ulang
                </Link>
              </div>
            ) : null}
          </FormAlert>
          {!queueSessionExpired ? (
            <button
              type="button"
              onClick={() => void fetchQueue(statusFilter, appliedSearch, page)}
              className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              Coba Muat Ulang Antrean
            </button>
          ) : null}
        </div>
      ) : null}

      {isLoadingQueue ? (
        <div
          aria-label="Memuat antrean verifikasi studio"
          className="space-y-3"
        >
          <div className="h-32 animate-pulse rounded-xl border border-border-default bg-surface" />
          <div className="h-32 animate-pulse rounded-xl border border-border-default bg-surface" />
        </div>
      ) : items.length === 0 ? (
        <section className="space-y-3 rounded-xl border border-dashed border-border-default bg-surface p-6 text-center">
          <p className="text-sm font-medium text-ink">
            Tidak ada pengajuan studio pada filter{" "}
            <span className="font-semibold">
              {STATUS_TABS.find((t) => t.value === statusFilter)?.label}
            </span>
            {appliedSearch ? ` dengan kata kunci "${appliedSearch}"` : ""}.
          </p>
          <div>
            <button
              type="button"
              disabled={isQueueLocked}
              onClick={handleResetFilters}
              className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg border border-border-default bg-surface px-4 text-sm font-medium text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              Reset Filter
            </button>
          </div>
        </section>
      ) : (
        <ul className="space-y-3">
          {items.map((profile) => {
            const isSelfOwned = profile.user_id === currentAdminId;
            const isRowMutating = mutatingId === profile.id;
            const canDecide = profile.verification_status === "pending";
            const actionDisabled =
              isSelfOwned || isQueueLocked || !canDecide;
            const safeUrl = sanitizeExternalHttpUrl(profile.website_url);

            return (
              <li
                key={profile.id}
                className="rounded-xl border border-border-default bg-surface p-4 shadow-xs sm:p-5"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="break-words text-base font-semibold text-ink">
                        {profile.studio_name}
                      </h3>
                      <span className="rounded-md border border-border-default bg-subtle px-2 py-0.5 text-xs font-medium text-ink-secondary">
                        {profile.country}
                      </span>
                      <VerificationStatusBadge
                        status={profile.verification_status}
                      />
                    </div>

                    <div className="grid gap-2 text-sm text-ink-secondary sm:grid-cols-2">
                      <div className="space-y-1 break-words">
                        <p className="break-words">
                          <span className="font-medium text-ink">Pemohon: </span>
                          {profile.user ? (
                            <>
                              {profile.user.full_name}{" "}
                              <span className="font-mono text-xs text-ink-muted">
                                (@{profile.user.username})
                              </span>
                            </>
                          ) : (
                            <span className="text-ink-muted">
                              Akun pemohon tidak tersedia
                            </span>
                          )}
                        </p>
                        {profile.user ? (
                          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                            <span className="break-words">
                              {profile.user.email}
                            </span>
                            <span
                              className={`font-mono rounded-md border px-2 py-0.5 text-xs font-semibold ${
                                profile.user.account_status === "suspended"
                                  ? "border-state-danger/30 bg-state-danger-bg text-state-danger"
                                  : "border-border-default bg-subtle text-ink-secondary"
                              }`}
                            >
                              {profile.user.account_status}
                            </span>
                          </div>
                        ) : null}
                      </div>
                      <p className="break-words">
                        <span className="font-medium text-ink">
                          Kontak Email:{" "}
                        </span>
                        {profile.contact_email}
                      </p>
                      <p className="break-words">
                        <span className="font-medium text-ink">Website: </span>
                        {safeUrl ? (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 break-words text-brand-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                          >
                            <span>{safeUrl}</span>
                            <ExternalLink
                              className="h-3.5 w-3.5 shrink-0"
                              aria-hidden="true"
                            />
                          </a>
                        ) : profile.website_url ? (
                          <span className="text-ink-muted">
                            Tautan tidak aman disembunyikan
                          </span>
                        ) : (
                          <span className="text-ink-muted">-</span>
                        )}
                      </p>
                      <p className="font-mono text-xs text-ink-muted tabular-nums">
                        Diajukan:{" "}
                        {profile.created_at
                          ? profile.created_at.slice(0, 10)
                          : "-"}
                        {profile.verified_at
                          ? ` • Terverifikasi: ${profile.verified_at.slice(0, 10)}`
                          : ""}
                        {profile.contact_phone
                          ? ` • Telp: ${profile.contact_phone}`
                          : ""}
                      </p>
                    </div>

                    {profile.supporting_document_note ? (
                      <p className="break-words rounded-lg border border-border-default bg-subtle p-3 text-xs leading-relaxed text-ink-secondary">
                        <span className="font-semibold text-ink">
                          Catatan Pendukung:{" "}
                        </span>
                        {profile.supporting_document_note}
                      </p>
                    ) : null}

                    {profile.rejection_reason ? (
                      <p className="break-words rounded-lg border border-state-danger/30 bg-state-danger-bg p-3 text-xs leading-relaxed text-ink">
                        <span className="font-semibold text-state-danger">
                          Alasan Penolakan:{" "}
                        </span>
                        {profile.rejection_reason}
                      </p>
                    ) : null}

                    {profile.verifier ? (
                      <p className="text-xs text-ink-muted">
                        Diputus oleh:{" "}
                        <span className="font-medium text-ink-secondary">
                          {profile.verifier.full_name} (@
                          {profile.verifier.username})
                        </span>
                      </p>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 flex-col gap-2 lg:items-end">
                    {canDecide ? (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={actionDisabled}
                          onClick={() => void handleApprove(profile)}
                          className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 rounded-lg bg-state-success px-4 text-sm font-semibold text-white transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-state-success disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {isRowMutating ? (
                            <Loader2
                              className="h-4 w-4 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <Check className="h-4 w-4" aria-hidden="true" />
                          )}
                          <span>Setujui</span>
                        </button>
                        <button
                          type="button"
                          disabled={actionDisabled}
                          onClick={() => {
                            clearPendingSearchTimer();
                            setActionFeedback(null);
                            setRejectTarget(profile);
                          }}
                          className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 rounded-lg border border-state-danger/40 bg-surface px-4 text-sm font-semibold text-state-danger transition-colors hover:bg-state-danger-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-state-danger disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                          <span>Tolak</span>
                        </button>
                      </div>
                    ) : null}

                    {isSelfOwned && canDecide ? (
                      <p className="inline-flex items-center gap-1 text-xs font-medium text-state-warning">
                        <ShieldAlert
                          className="h-3.5 w-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Butuh verifikasi Admin lain</span>
                      </p>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {meta.last_page > 1 ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border-default bg-surface p-3.5">
          <button
            type="button"
            disabled={isQueueLocked || isLoadingQueue || page <= 1}
            onClick={() => {
              const prevPage = Math.max(1, page - 1);
              setPage(prevPage);
              void fetchQueue(statusFilter, appliedSearch, prevPage);
            }}
            className="inline-flex min-h-11 sm:min-h-10 items-center gap-1 rounded-lg border border-border-default bg-surface px-3.5 text-sm font-medium text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            <span>Sebelumnya</span>
          </button>

          <span className="font-mono text-xs text-ink-secondary tabular-nums">
            {page} / {meta.last_page}
          </span>

          <button
            type="button"
            disabled={
              isQueueLocked || isLoadingQueue || page >= meta.last_page
            }
            onClick={() => {
              const nextPage = Math.min(meta.last_page, page + 1);
              setPage(nextPage);
              void fetchQueue(statusFilter, appliedSearch, nextPage);
            }}
            className="inline-flex min-h-11 sm:min-h-10 items-center gap-1 rounded-lg border border-border-default bg-surface px-3.5 text-sm font-medium text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span>Berikutnya</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <RejectDeveloperModal
        profile={rejectTarget}
        onClose={() => {
          updateMutatingId(null);
          setRejectTarget(null);
        }}
        onSubmittingChange={(submitting) => {
          updateMutatingId(submitting && rejectTarget ? rejectTarget.id : null);
        }}
        onSuccess={async (updatedProfile) => {
          updateMutatingId(updatedProfile.id);
          setRejectTarget(null);
          try {
            await applyPostMutationSync(
              updatedProfile,
              `Pengajuan studio "${updatedProfile.studio_name}" telah ditolak.`,
            );
            feedbackRef.current?.focus();
          } finally {
            updateMutatingId(null);
          }
        }}
      />
    </div>
  );
}
