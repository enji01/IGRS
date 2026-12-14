"use client";

import {
  Edit3,
  Eye,
  GitBranch,
  Globe,
  Lock,
  PlusCircle,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { SubmissionStatusBadge } from "@/components/developer/submission/SubmissionStatusBadge";
import { IgrsAgeBadge } from "@/components/evaluator/IgrsAgeBadge";
import { FormAlert } from "@/components/ui/FormAlert";
import { parseBffError } from "@/lib/bff-error";
import { extractFirstFieldError } from "@/lib/validators/evaluator";
import {
  createGameVersionSchema,
  getReleaseStatusMeta,
  getVersionUpdateTypeLabel,
  hasActiveNonTerminalSubmission,
  type DeveloperGameDetail,
  type SubmissionDetail,
} from "@/lib/validators/submission";

export function GameVersionManagerPanel({
  initialGame,
  isVerifiedDeveloper,
}: {
  initialGame: DeveloperGameDetail;
  isVerifiedDeveloper: boolean;
}) {
  const router = useRouter();
  const [game, setGame] = useState<DeveloperGameDetail>(initialGame);
  const [releaseDateInput, setReleaseDateInput] = useState(
    initialGame.release_date ?? "",
  );
  const [isTogglingRelease, setIsTogglingRelease] = useState(false);
  const [releaseError, setReleaseError] = useState<string | null>(null);
  const [releaseSuccess, setReleaseSuccess] = useState<string | null>(null);

  const publishedVersion =
    game.versions.find((v) => v.is_published_version) ?? null;
  const hasPublishedClassification =
    game.official_age_category !== null && publishedVersion !== null;
  const hasOpenSubmission = hasActiveNonTerminalSubmission(game.versions);
  const activeOpenSub =
    game.versions
      .flatMap((v) => v.submissions)
      .find((s) => s.status !== "approved" && s.status !== "rejected") ?? null;

  const [versionNumber, setVersionNumber] = useState("");
  const [updateType, setUpdateType] = useState<"minor_patch" | "content_update">(
    hasPublishedClassification ? "minor_patch" : "content_update",
  );
  const [changelog, setChangelog] = useState("");
  const [cloneLatestAssets, setCloneLatestAssets] = useState(true);
  const [isCreatingVersion, setIsCreatingVersion] = useState(false);
  const [versionError, setVersionError] = useState<string | null>(null);
  const [versionFieldErrors, setVersionFieldErrors] = useState<
    Record<string, string[]>
  >({});

  const [creatingRevisionId, setCreatingRevisionId] = useState<number | null>(
    null,
  );
  const [revisionError, setRevisionError] = useState<string | null>(null);
  const [isSessionExpired, setIsSessionExpired] = useState(false);

  const releaseMeta = getReleaseStatusMeta(game.release_status);
  const isReleased = game.release_status === "released";

  async function handleToggleRelease() {
    if (
      isTogglingRelease ||
      !hasPublishedClassification ||
      !isVerifiedDeveloper
    ) {
      return;
    }

    setIsTogglingRelease(true);
    setReleaseError(null);
    setReleaseSuccess(null);
    setIsSessionExpired(false);

    const nextStatus = isReleased ? "unreleased" : "released";
    const payload: {
      release_status: "unreleased" | "released";
      release_date?: string | null;
    } = {
      release_status: nextStatus,
    };

    const trimmedDate = releaseDateInput.trim();
    if (trimmedDate !== "") {
      payload.release_date = trimmedDate;
    }

    try {
      const response = await fetch(
        `/api/developer/games/${game.id}/release-status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );

      if (!response.ok) {
        if (response.status === 401) {
          setIsSessionExpired(true);
          setReleaseError("Sesi login Anda berakhir. Silakan masuk kembali.");
          return;
        }
        const parsed = await parseBffError(response);
        setReleaseError(
          extractFirstFieldError(parsed.fieldErrors) ?? parsed.message,
        );
        return;
      }

      const json = (await response.json()) as {
        data?: { release_status: string; release_date: string | null };
      };
      if (json.data) {
        setGame((prev) => ({
          ...prev,
          release_status: json.data!.release_status,
          release_date: json.data!.release_date,
        }));
        setReleaseDateInput(json.data.release_date ?? "");
        setReleaseSuccess(
          json.data.release_status === "released"
            ? "Game berhasil dipublikasikan ke katalog publik."
            : "Game dikembalikan ke status Unreleased (tersembunyi dari publik).",
        );
      }
      router.refresh();
    } catch {
      setReleaseError("Gagal menghubungi server saat memperbarui status rilis.");
    } finally {
      setIsTogglingRelease(false);
    }
  }

  async function handleCreateVersion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isCreatingVersion || !isVerifiedDeveloper || hasOpenSubmission) {
      return;
    }

    setVersionError(null);
    setVersionFieldErrors({});
    setIsSessionExpired(false);

    const parsed = createGameVersionSchema.safeParse({
      version_number: versionNumber,
      update_type: updateType,
      changelog,
      clone_latest_assets: cloneLatestAssets,
    });
    if (!parsed.success) {
      setVersionFieldErrors(parsed.error.flatten().fieldErrors);
      setVersionError("Periksa kembali detail versi baru yang ditandai.");
      return;
    }

    setIsCreatingVersion(true);
    try {
      const response = await fetch(`/api/developer/games/${game.id}/versions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      if (!response.ok) {
        if (response.status === 401) {
          setIsSessionExpired(true);
          setVersionError("Sesi login Anda berakhir. Silakan masuk kembali.");
          return;
        }
        const bffErr = await parseBffError(response);
        setVersionFieldErrors(bffErr.fieldErrors);
        setVersionError(
          extractFirstFieldError(bffErr.fieldErrors) ?? bffErr.message,
        );
        return;
      }

      const json = (await response.json()) as { data?: SubmissionDetail };
      if (json.data?.id) {
        router.push(`/developer/submissions/${json.data.id}/edit`);
        router.refresh();
        return;
      }
      setVersionError("Respons pembuatan versi baru tidak lengkap.");
    } catch {
      setVersionError("Gagal menghubungi server saat membuat versi baru.");
    } finally {
      setIsCreatingVersion(false);
    }
  }

  async function handleCreateRevision(submissionId: number) {
    if (creatingRevisionId !== null || !isVerifiedDeveloper) return;
    setCreatingRevisionId(submissionId);
    setRevisionError(null);
    setIsSessionExpired(false);

    try {
      const response = await fetch(
        `/api/developer/submissions/${submissionId}/revisions`,
        { method: "POST" },
      );

      if (!response.ok) {
        if (response.status === 401) {
          setIsSessionExpired(true);
          setRevisionError("Sesi login Anda berakhir. Silakan masuk kembali.");
          return;
        }
        const parsed = await parseBffError(response);
        setRevisionError(parsed.message);
        return;
      }

      const json = (await response.json()) as { data?: SubmissionDetail };
      if (json.data?.id) {
        router.push(`/developer/submissions/${json.data.id}/edit`);
        router.refresh();
        return;
      }
      setRevisionError("Respons pembuatan draft revisi tidak lengkap.");
    } catch {
      setRevisionError("Gagal menghubungi server saat membuat draft revisi.");
    } finally {
      setCreatingRevisionId(null);
    }
  }

  return (
    <div className="space-y-6">
      {isSessionExpired ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-state-danger/30 bg-state-danger-bg p-4">
          <p className="text-sm font-medium text-state-danger">
            Sesi login Anda telah berakhir. Silakan masuk kembali untuk melanjutkan.
          </p>
          <Link
            href={`/login?redirect=/developer/games/${game.id}/versions`}
            className="inline-flex min-h-11 sm:min-h-10 items-center rounded-lg bg-brand-primary px-4 text-xs font-semibold text-white hover:bg-brand-hover"
          >
            Masuk Kembali
          </Link>
        </div>
      ) : null}

      {!isVerifiedDeveloper ? (
        <FormAlert
          variant="info"
          title="Verifikasi Studio Diperlukan (RULE-07)"
          message="Pembuatan versi baru, pengajuan revisi, dan kontrol status rilis publik hanya tersedia setelah profil studio disetujui Administrator. Periksa status di halaman Registrasi Studio."
        />
      ) : null}

      {/* Card 1: Klasifikasi Resmi & Kontrol Publikasi (Unreleased vs Released) */}
      <section className="space-y-4 rounded-xl border border-border-default bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-3 border-b border-border-default pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-xl font-bold text-ink">
                {game.title}
              </h2>
              {game.official_age_category ? (
                <IgrsAgeBadge code={game.official_age_category.code} size="md" />
              ) : (
                <span className="rounded-md border border-border-default bg-subtle px-2.5 py-0.5 text-xs font-semibold text-ink-secondary">
                  Belum Terklasifikasi
                </span>
              )}
              <span
                className={`rounded-md border px-2.5 py-0.5 text-xs font-semibold ${releaseMeta.badgeClass}`}
              >
                {releaseMeta.label}
              </span>
            </div>
            <p className="text-xs text-ink-secondary">
              Slug publik:{" "}
              <code className="font-mono text-ink">/games/{game.slug}</code>
              {publishedVersion ? (
                <>
                  {" "}
                  &middot; Versi terbit aktif:{" "}
                  <strong className="font-mono text-ink">
                    v{publishedVersion.version_number}
                  </strong>
                </>
              ) : null}
            </p>
          </div>
        </div>

        {publishedVersion && hasOpenSubmission ? (
          <FormAlert
            variant="info"
            message={`Versi v${publishedVersion.version_number} tetap menjadi versi resmi yang aktif tanpa gangguan selama pengajuan atau evaluasi versi baru masih berlangsung (RULE-03).`}
          />
        ) : null}

        {releaseError ? (
          <FormAlert variant="danger" message={releaseError} />
        ) : null}
        {releaseSuccess ? (
          <FormAlert variant="success" message={releaseSuccess} />
        ) : null}

        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="w-full space-y-1.5 sm:max-w-xs">
            <label
              htmlFor="release-date-input"
              className="block text-xs font-semibold text-ink-secondary"
            >
              Tanggal Rilis Publik (Opsional, YYYY-MM-DD)
            </label>
            <input
              id="release-date-input"
              type="date"
              value={releaseDateInput}
              disabled={!hasPublishedClassification || !isVerifiedDeveloper || isTogglingRelease}
              onChange={(e) => setReleaseDateInput(e.target.value)}
              className="min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:bg-subtle"
            />
          </div>

          <button
            type="button"
            disabled={
              !hasPublishedClassification ||
              !isVerifiedDeveloper ||
              isTogglingRelease
            }
            onClick={() => void handleToggleRelease()}
            className={`inline-flex min-h-11 sm:min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-60 ${
              isReleased
                ? "border border-border-default bg-surface text-ink hover:bg-subtle"
                : "bg-brand-primary text-white hover:bg-brand-hover"
            }`}
          >
            {isReleased ? (
              <Lock className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Globe className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {isTogglingRelease
                ? "Memperbarui..."
                : isReleased
                  ? "Kembalikan ke Unreleased"
                  : "Publikasikan ke Katalog"}
            </span>
          </button>
        </div>

        {!hasPublishedClassification ? (
          <p className="text-xs text-ink-muted">
            Kontrol tayang terkunci sampai game memiliki setidaknya satu versi yang disetujui Evaluator dengan klasifikasi usia resmi IGRS.
          </p>
        ) : null}
      </section>

      {/* Card 2: Buat Versi Baru (Minor Patch vs Content Update) */}
      <section className="space-y-4 rounded-xl border border-border-default bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex items-center gap-2 border-b border-border-default pb-3">
          <PlusCircle className="h-4 w-4 text-brand-primary" aria-hidden="true" />
          <h3 className="text-base font-bold text-ink">
            Ajukan Pembaruan Versi Baru (RULE-08)
          </h3>
        </div>

        {hasOpenSubmission && activeOpenSub ? (
          <div className="space-y-2">
            <FormAlert
              variant="warning"
              message="Masih terdapat pengajuan versi yang sedang aktif (Draft, Evaluasi, atau Perlu Revisi). Selesaikan atau hapus draft tersebut sebelum membuat versi baru."
            />
            <Link
              href={
                activeOpenSub.status === "draft"
                  ? `/developer/submissions/${activeOpenSub.id}/edit`
                  : `/developer/submissions/${activeOpenSub.id}`
              }
              className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-lg border border-border-default bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-subtle"
            >
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {activeOpenSub.status === "draft"
                  ? "Buka Draft Aktif"
                  : "Lacak Pengajuan Aktif"}
              </span>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleCreateVersion} className="space-y-4">
            {versionError ? (
              <div className="space-y-2">
                <FormAlert variant="danger" message={versionError} />
                {isSessionExpired ? (
                  <Link
                    href={`/login?redirect=/developer/games/${game.id}/versions`}
                    className="inline-flex min-h-11 sm:min-h-10 items-center rounded-lg bg-brand-primary px-4 text-xs font-semibold text-white hover:bg-brand-hover"
                  >
                    Masuk Kembali
                  </Link>
                ) : null}
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="new-version-number"
                  className="block text-xs font-semibold text-ink-secondary"
                >
                  Nomor Versi Baru *
                </label>
                <input
                  id="new-version-number"
                  type="text"
                  value={versionNumber}
                  disabled={!isVerifiedDeveloper || isCreatingVersion}
                  onChange={(e) => setVersionNumber(e.target.value)}
                  placeholder="Contoh: 1.0.1 atau 2.0.0"
                  aria-invalid={Boolean(versionFieldErrors.version_number?.[0])}
                  className="min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3 font-mono text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:bg-subtle"
                />
                {versionFieldErrors.version_number?.[0] ? (
                  <p className="text-xs text-state-danger">
                    {versionFieldErrors.version_number[0]}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="new-version-type"
                  className="block text-xs font-semibold text-ink-secondary"
                >
                  Tipe Pembaruan *
                </label>
                <select
                  id="new-version-type"
                  value={updateType}
                  disabled={!isVerifiedDeveloper || isCreatingVersion}
                  onChange={(e) =>
                    setUpdateType(
                      e.target.value as "minor_patch" | "content_update",
                    )
                  }
                  aria-invalid={Boolean(versionFieldErrors.update_type?.[0])}
                  className="min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:bg-subtle"
                >
                  <option
                    value="minor_patch"
                    disabled={!hasPublishedClassification}
                  >
                    Minor Patch (Verifikasi Ringan Evaluator — Tanpa AI)
                  </option>
                  <option value="content_update">
                    Content Update (Siklus Penuh AI Pre-Rating &amp; Evaluator)
                  </option>
                </select>
                {versionFieldErrors.update_type?.[0] ? (
                  <p className="text-xs text-state-danger">
                    {versionFieldErrors.update_type[0]}
                  </p>
                ) : !hasPublishedClassification ? (
                  <p className="text-xs text-ink-muted">
                    Minor Patch hanya tersedia setelah game memiliki versi yang telah disetujui Evaluator.
                  </p>
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="new-version-changelog"
                className="block text-xs font-semibold text-ink-secondary"
              >
                Catatan Perubahan Versi / Changelog (Min. 10 karakter) *
              </label>
              <textarea
                id="new-version-changelog"
                rows={3}
                value={changelog}
                disabled={!isVerifiedDeveloper || isCreatingVersion}
                onChange={(e) => setChangelog(e.target.value)}
                placeholder="Jelaskan perbaikan bug atau penambahan konten/fitur pada versi ini..."
                aria-invalid={Boolean(versionFieldErrors.changelog?.[0])}
                className="w-full rounded-lg border border-border-default bg-surface p-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:bg-subtle"
              />
              {versionFieldErrors.changelog?.[0] ? (
                <p className="text-xs text-state-danger">
                  {versionFieldErrors.changelog[0]}
                </p>
              ) : null}
            </div>

            <label className="flex min-h-11 sm:min-h-10 cursor-pointer items-center gap-2.5 text-xs text-ink-secondary">
              <input
                type="checkbox"
                checked={cloneLatestAssets}
                disabled={!isVerifiedDeveloper || isCreatingVersion}
                onChange={(e) => setCloneLatestAssets(e.target.checked)}
                className="h-4 w-4 rounded border-border-default text-brand-primary"
              />
              <span>
                Salin aset media dan deklarasi konten dari versi sebelumnya ke draft baru (konfirmasi akurasi Step 3 tetap diwajibkan)
              </span>
            </label>

            <button
              type="submit"
              disabled={!isVerifiedDeveloper || isCreatingVersion}
              className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-2 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-60"
            >
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              <span>
                {isCreatingVersion
                  ? "Membuat Draft Versi..."
                  : "Buat Draft Versi Baru"}
              </span>
            </button>
          </form>
        )}
      </section>

      {/* Card 3: Timeline Riwayat Versi & Percobaan */}
      <section className="space-y-4 rounded-xl border border-border-default bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex items-center gap-2 border-b border-border-default pb-3">
          <GitBranch className="h-4 w-4 text-brand-primary" aria-hidden="true" />
          <h3 className="text-base font-bold text-ink">
            Riwayat Versi &amp; Pengajuan ({game.versions.length})
          </h3>
        </div>

        {revisionError ? (
          <div className="space-y-2">
            <FormAlert variant="danger" message={revisionError} />
            {isSessionExpired ? (
              <Link
                href={`/login?redirect=/developer/games/${game.id}/versions`}
                className="inline-flex min-h-11 sm:min-h-10 items-center rounded-lg bg-brand-primary px-4 text-xs font-semibold text-white hover:bg-brand-hover"
              >
                Masuk Kembali
              </Link>
            ) : null}
          </div>
        ) : null}

        <div className="space-y-4">
          {game.versions.map((version) => {
            const hasOpenSiblingInVersion = version.submissions.some(
              (s) =>
                s.status !== "approved" &&
                s.status !== "rejected" &&
                s.status !== "revision_required",
            );

            return (
              <article
                key={version.id}
                className="space-y-3 rounded-xl border border-border-default bg-subtle p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-ink tabular-nums">
                      v{version.version_number}
                    </span>
                    <span className="rounded-md border border-border-default bg-surface px-2 py-0.5 text-xs font-medium text-ink-secondary">
                      {getVersionUpdateTypeLabel(version.update_type)}
                    </span>
                    {version.is_published_version ? (
                      <span className="rounded-md border border-state-success/30 bg-state-success-bg px-2 py-0.5 text-xs font-semibold text-state-success">
                        Versi Terbit Publik
                      </span>
                    ) : null}
                  </div>
                </div>

                {version.changelog ? (
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-ink-secondary">
                    {version.changelog}
                  </p>
                ) : null}

                <div className="space-y-2.5">
                  {version.submissions.map((sub) => {
                    const hasChildRevision = version.submissions.some(
                      (s) => s.parent_submission_id === sub.id,
                    );
                    const canCreateRevision =
                      sub.status === "revision_required" &&
                      isVerifiedDeveloper &&
                      !hasOpenSiblingInVersion &&
                      !hasChildRevision;
                    const latestDecision = sub.rating_decisions?.[0] ?? null;

                    return (
                      <div
                        key={sub.id}
                        className="space-y-2 rounded-lg border border-border-default bg-surface p-3.5"
                      >
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-ink tabular-nums">
                              Percobaan #{sub.attempt_number}
                            </span>
                            <SubmissionStatusBadge status={sub.status} />
                            <span className="font-mono text-xs text-ink-muted tabular-nums">
                              Aset: {sub.assets_count}
                            </span>
                            {sub.ai_result?.recommended_age_code ? (
                              <span className="rounded-md border border-state-info/30 bg-state-info-bg px-2 py-0.5 text-xs font-medium text-state-info">
                                AI: {sub.ai_result.recommended_age_code}
                              </span>
                            ) : null}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={
                                sub.status === "draft"
                                  ? `/developer/submissions/${sub.id}/edit`
                                  : `/developer/submissions/${sub.id}`
                              }
                              className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-lg border border-border-default bg-surface px-3 text-xs font-semibold text-ink hover:bg-subtle"
                            >
                              {sub.status === "draft" ? (
                                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              <span>
                                {sub.status === "draft"
                                  ? "Lanjutkan Draft"
                                  : "Lacak Pengajuan"}
                              </span>
                            </Link>

                            {canCreateRevision ? (
                              <button
                                type="button"
                                disabled={creatingRevisionId === sub.id}
                                onClick={() => void handleCreateRevision(sub.id)}
                                className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-lg bg-brand-primary px-3 text-xs font-semibold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-60"
                              >
                                <RefreshCw
                                  className={`h-3.5 w-3.5 ${creatingRevisionId === sub.id ? "animate-spin" : ""}`}
                                  aria-hidden="true"
                                />
                                <span>
                                  {creatingRevisionId === sub.id
                                    ? "Membuat Revisi..."
                                    : "Buat Draft Perbaikan"}
                                </span>
                              </button>
                            ) : null}
                          </div>
                        </div>

                        {latestDecision ? (
                          <div className="rounded-lg border border-border-default bg-subtle p-3 text-xs">
                            <p className="font-semibold text-ink">
                              Catatan Evaluator (
                              {latestDecision.decider?.full_name ?? "Evaluator"}):
                            </p>
                            <p className="mt-1 whitespace-pre-wrap text-ink-secondary">
                              {latestDecision.decision_reason}
                            </p>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
