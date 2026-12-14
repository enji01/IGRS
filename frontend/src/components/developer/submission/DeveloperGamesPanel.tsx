"use client";

import { Building2, Gamepad2, Loader2, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  DeleteDraftModal,
  type DraftDeleteTarget,
} from "@/components/developer/submission/DeleteDraftModal";
import { DeveloperGameCard } from "@/components/developer/submission/DeveloperGameCard";
import { FormAlert } from "@/components/ui/FormAlert";
import { parseBffError } from "@/lib/bff-error";
import type { DeveloperGamesPageResult } from "@/lib/developer-server";
import type { DeveloperGamesResponse } from "@/lib/validators/submission";

type PanelInitialState = Exclude<
  DeveloperGamesPageResult,
  { status: "unauthenticated" } | { status: "invalid" }
>;

export function DeveloperGamesPanel({
  initialState,
}: {
  initialState: PanelInitialState;
}) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState("all");
  const [gamesData, setGamesData] = useState<DeveloperGamesResponse | null>(
    initialState.status === "ready" ? initialState.games : null,
  );
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    initialState.status === "error" ? initialState.message : null,
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DraftDeleteTarget | null>(
    null,
  );
  const feedbackRef = useRef<HTMLDivElement | null>(null);

  if (initialState.status === "no_profile") {
    return (
      <section className="space-y-4 rounded-xl border border-border-default bg-surface p-6 shadow-xs">
        <div className="flex items-start gap-3">
          <Building2
            className="mt-0.5 h-5 w-5 shrink-0 text-brand-primary"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-ink">
              Profil Studio Belum Terdaftar
            </h2>
            <p className="text-sm leading-relaxed text-ink-secondary">
              Daftarkan identitas studio Anda terlebih dahulu sebelum membuat
              draft atau mengajukan klasifikasi usia game IGRS.
            </p>
          </div>
        </div>
        <Link
          href="/developer/register"
          className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        >
          Daftarkan Studio
        </Link>
      </section>
    );
  }

  if (initialState.status === "archived") {
    return (
      <section className="rounded-xl border border-border-default bg-surface p-6 shadow-xs">
        <FormAlert
          variant="warning"
          title="Profil Studio Diarsipkan"
          message={initialState.message}
        />
      </section>
    );
  }

  async function loadGames(nextFilter: string, nextPage: number) {
    setIsLoading(true);
    setErrorMessage(null);
    const params = new URLSearchParams();
    if (nextFilter !== "all") params.set("status", nextFilter);
    if (nextPage > 1) params.set("page", String(nextPage));
    const qs = params.toString() ? `?${params.toString()}` : "";

    try {
      const response = await fetch(`/api/developer/games${qs}`, {
        method: "GET",
      });
      if (!response.ok) {
        const err = await parseBffError(response);
        setErrorMessage(err.message);
        return;
      }
      const json = (await response.json()) as DeveloperGamesResponse;
      setGamesData(json);
    } catch {
      setErrorMessage("Gagal memuat daftar pengajuan game.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleFilterChange(nextFilter: string) {
    setStatusFilter(nextFilter);
    setFeedback(null);
    await loadGames(nextFilter, 1);
  }

  async function handleDraftDeleted(submissionId: number, message: string) {
    setDeleteTarget(null);
    setFeedback(message);
    requestAnimationFrame(() => feedbackRef.current?.focus());

    const currentItems = gamesData?.data ?? [];
    const currentPage = gamesData?.meta.current_page ?? 1;
    const remainingOnPage = currentItems.filter(
      (g) => g.latest_submission?.id !== submissionId,
    ).length;
    const targetPage =
      remainingOnPage === 0 && currentPage > 1 ? currentPage - 1 : currentPage;

    await loadGames(statusFilter, targetPage);
    router.refresh();
  }

  const items = gamesData?.data ?? [];
  const meta = gamesData?.meta ?? {
    current_page: 1,
    last_page: 1,
    per_page: 15,
    total: 0,
  };

  return (
    <div className="space-y-5">
      {initialState.status === "ready" &&
      initialState.profileStatus !== "verified" ? (
        <FormAlert
          variant="info"
          title="Mode Draft Studio Aktif"
          message="Profil studio Anda belum terverifikasi penuh. Anda tetap dapat menyusun draft, mengunggah aset, dan mengisi deklarasi konten, namun tombol Submit final baru dibuka setelah verifikasi Admin selesai."
        />
      ) : null}

      {feedback ? (
        <div
          ref={feedbackRef}
          tabIndex={-1}
          className="rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        >
          <FormAlert variant="success" message={feedback} />
        </div>
      ) : null}

      {errorMessage ? (
        <div className="space-y-3">
          <FormAlert variant="danger" message={errorMessage} />
          <button
            type="button"
            onClick={() => loadGames(statusFilter, meta.current_page)}
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg border border-border-default bg-surface px-4 text-sm font-medium text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            Muat Ulang Daftar
          </button>
        </div>
      ) : null}

      <div className="flex flex-col gap-3 rounded-xl border border-border-default bg-surface p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <label
            htmlFor="games-status-filter"
            className="text-sm font-medium text-ink"
          >
            Filter Status:
          </label>
          <select
            id="games-status-filter"
            value={statusFilter}
            onChange={(e) => handleFilterChange(e.target.value)}
            disabled={isLoading}
            className="min-h-11 sm:min-h-10 rounded-lg border border-border-default bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            <option value="all">Semua Status</option>
            <option value="draft">Draft</option>
            <option value="submitted">Dikirim</option>
            <option value="under_evaluation">Sedang Dievaluasi</option>
            <option value="revision_required">Perlu Revisi</option>
            <option value="approved">Disetujui</option>
            <option value="rejected">Ditolak</option>
          </select>
          {isLoading ? (
            <Loader2
              className="h-4 w-4 animate-spin text-brand-primary"
              aria-hidden="true"
            />
          ) : null}
        </div>

        <Link
          href="/developer/games/new"
          className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Buat Pengajuan Baru</span>
        </Link>
      </div>

      {items.length === 0 && !errorMessage ? (
        <section className="space-y-3 rounded-xl border border-dashed border-border-default bg-surface p-8 text-center">
          <Gamepad2
            className="mx-auto h-8 w-8 text-ink-muted"
            aria-hidden="true"
          />
          <h2 className="text-base font-semibold text-ink">
            Belum Ada Pengajuan Game
          </h2>
          <p className="mx-auto max-w-md text-sm text-ink-secondary">
            Mulai buat draft pengajuan game pertama Anda melalui wizard
            3-langkah untuk klasifikasi usia IGRS.
          </p>
        </section>
      ) : (
        <div className="space-y-3">
          {items.map((game) => (
            <DeveloperGameCard
              key={game.id}
              game={game}
              onDeleteClick={setDeleteTarget}
            />
          ))}
        </div>
      )}

      {meta.last_page > 1 ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-border-default bg-surface px-4 py-3 text-sm">
          <span className="font-mono tabular-nums text-ink-secondary">
            Halaman {meta.current_page} / {meta.last_page} (Total {meta.total})
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={meta.current_page <= 1 || isLoading}
              onClick={() => loadGames(statusFilter, meta.current_page - 1)}
              className="inline-flex min-h-11 sm:min-h-10 items-center rounded-lg border border-border-default px-3 font-medium text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-50"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={meta.current_page >= meta.last_page || isLoading}
              onClick={() => loadGames(statusFilter, meta.current_page + 1)}
              className="inline-flex min-h-11 sm:min-h-10 items-center rounded-lg border border-border-default px-3 font-medium text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-50"
            >
              Berikutnya
            </button>
          </div>
        </div>
      ) : null}

      <DeleteDraftModal
        target={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onSuccess={handleDraftDeleted}
      />
    </div>
  );
}
