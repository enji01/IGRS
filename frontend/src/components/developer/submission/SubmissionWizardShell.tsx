"use client";

import { Lock, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { SubmissionStatusBadge } from "@/components/developer/submission/SubmissionStatusBadge";
import { WizardStepAssets } from "@/components/developer/submission/WizardStepAssets";
import { WizardStepDeclaration } from "@/components/developer/submission/WizardStepDeclaration";
import { WizardStepMetadata } from "@/components/developer/submission/WizardStepMetadata";
import { FormAlert } from "@/components/ui/FormAlert";
import { parseBffError } from "@/lib/bff-error";
import {
  getVersionUpdateTypeLabel,
  type ContentDeclarationItem,
  type GameAssetItem,
  type SubmissionDetail,
  type TaxonomiesData,
} from "@/lib/validators/submission";

interface SubmissionWizardShellProps {
  initialSubmission: SubmissionDetail;
  taxonomies: TaxonomiesData;
  isVerifiedDeveloper: boolean;
  initialStep?: 1 | 2 | 3;
}

export function SubmissionWizardShell({
  initialSubmission,
  taxonomies,
  isVerifiedDeveloper,
  initialStep = 1,
}: SubmissionWizardShellProps) {
  const router = useRouter();
  const [submission, setSubmission] =
    useState<SubmissionDetail>(initialSubmission);
  const [isForceLocked, setIsForceLocked] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(initialStep);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [isCreatingRevision, setIsCreatingRevision] = useState(false);
  const [revisionErr, setRevisionErr] = useState<string | null>(null);
  const [isRevisionSessionExpired, setIsRevisionSessionExpired] =
    useState(false);
  const bannerRef = useRef<HTMLDivElement | null>(null);

  const isReadOnly = submission.status !== "draft" || isForceLocked;
  const gameId = submission.game_version?.game?.id;
  const gameTitle = submission.game_version?.game?.title ?? "Draft Game";
  const updateType = submission.game_version?.update_type;

  async function handleCreateRevision() {
    if (isCreatingRevision || !isVerifiedDeveloper) return;
    setIsCreatingRevision(true);
    setRevisionErr(null);
    setIsRevisionSessionExpired(false);

    try {
      const response = await fetch(
        `/api/developer/submissions/${submission.id}/revisions`,
        { method: "POST" },
      );
      if (!response.ok) {
        if (response.status === 401) {
          setIsRevisionSessionExpired(true);
          setRevisionErr("Sesi login Anda berakhir. Silakan masuk kembali.");
          return;
        }
        const parsed = await parseBffError(response);
        setRevisionErr(parsed.message);
        return;
      }

      const json = (await response.json()) as { data?: SubmissionDetail };
      if (json.data?.id) {
        router.push(`/developer/submissions/${json.data.id}/edit`);
        router.refresh();
        return;
      }
      setRevisionErr("Respons pembuatan draft perbaikan tidak lengkap.");
    } catch {
      setRevisionErr("Gagal terhubung ke server saat membuat draft perbaikan.");
    } finally {
      setIsCreatingRevision(false);
    }
  }

  function handleLocked(message: string) {
    setIsForceLocked(true);
    setBannerMsg(message);
    requestAnimationFrame(() => bannerRef.current?.focus());
    router.refresh();
  }

  function handleMetadataUpdated(
    updated: SubmissionDetail,
    goNextStep: boolean,
  ) {
    setSubmission(updated);
    if (goNextStep) {
      setStep(2);
    }
  }

  function handleAssetAdded(asset: GameAssetItem) {
    setSubmission((prev) => ({
      ...prev,
      assets: [...(prev.assets ?? []), asset],
    }));
  }

  function handleAssetRemoved(assetId: number) {
    setSubmission((prev) => ({
      ...prev,
      assets: (prev.assets ?? []).filter((a) => a.id !== assetId),
    }));
  }

  function handleDeclarationSaved(declaration: ContentDeclarationItem) {
    setSubmission((prev) => ({ ...prev, content_declaration: declaration }));
  }

  function handleSubmitted(updated: SubmissionDetail, message: string) {
    setSubmission(updated);
    setBannerMsg(message);
    requestAnimationFrame(() => bannerRef.current?.focus());
    router.refresh();
  }

  const steps: Array<{ id: 1 | 2 | 3; label: string }> = [
    { id: 1, label: "1. Metadata Game" },
    { id: 2, label: "2. Aset Media Privat" },
    { id: 3, label: "3. Deklarasi & Submit" },
  ];

  return (
    <div className="space-y-5">
      <section className="flex flex-col justify-between gap-3 rounded-xl border border-border-default bg-surface p-5 shadow-xs sm:flex-row sm:items-center">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-lg font-bold text-ink">{gameTitle}</h2>
            <SubmissionStatusBadge status={submission.status} />
          </div>
          <p className="font-mono text-xs tabular-nums text-ink-secondary">
            Versi v{submission.game_version?.version_number ?? "1.0.0"} &middot;{" "}
            {getVersionUpdateTypeLabel(updateType)} &middot; Percobaan #
            {submission.attempt_number}
          </p>
        </div>
        {gameId ? (
          <Link
            href={`/developer/games/${gameId}/versions`}
            className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center justify-center rounded-lg border border-border-default bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-subtle"
          >
            Riwayat Versi &amp; Rilis
          </Link>
        ) : null}
      </section>

      {submission.status === "waiting_for_review" &&
      updateType === "minor_patch" ? (
        <FormAlert
          variant="info"
          message="Pembaruan Minor Patch melewati antrean pra-analisis AI dan langsung diteruskan ke antrean verifikasi ringan Evaluator (RULE-08)."
        />
      ) : null}

      {isReadOnly ? (
        <div
          ref={bannerRef}
          tabIndex={-1}
          className="space-y-3 rounded-xl border border-state-info/30 bg-state-info-bg p-4 text-sm text-state-info focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        >
          <div className="flex items-start gap-3">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">Pengajuan Terkunci (Read-Only)</p>
              <p>
                {bannerMsg ??
                  (submission.status === "revision_required"
                    ? "Evaluator meminta perbaikan pada pengajuan ini. Buat draft perbaikan baru agar histori percobaan sebelumnya tetap tersimpan."
                    : "Pengajuan sudah dikirim dan tidak dapat diubah lagi selama proses evaluasi berlangsung.")}
              </p>
            </div>
          </div>

          {submission.status === "revision_required" ? (
            <div className="space-y-2 pl-7">
              {revisionErr ? (
                <FormAlert variant="danger" message={revisionErr} />
              ) : null}
              {isRevisionSessionExpired ? (
                <Link
                  href={`/login?redirect=/developer/submissions/${submission.id}/edit`}
                  className="inline-flex min-h-11 sm:min-h-10 items-center rounded-lg bg-brand-primary px-3.5 text-xs font-semibold text-white"
                >
                  Masuk Kembali
                </Link>
              ) : null}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!isVerifiedDeveloper || isCreatingRevision}
                  onClick={() => void handleCreateRevision()}
                  className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-lg bg-brand-primary px-4 text-xs font-semibold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isCreatingRevision ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  <span>
                    {isCreatingRevision
                      ? "Membuat Draft Perbaikan..."
                      : `Buat Draft Perbaikan (Percobaan #${submission.attempt_number + 1})`}
                  </span>
                </button>
                {!isVerifiedDeveloper ? (
                  <span className="text-xs text-ink-secondary">
                    (Memerlukan status studio Developer Verified)
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : bannerMsg ? (
        <div
          ref={bannerRef}
          tabIndex={-1}
          className="rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        >
          <FormAlert variant="warning" message={bannerMsg} />
        </div>
      ) : null}

      <nav
        aria-label="Langkah Wizard Pengajuan"
        className="grid gap-2 sm:grid-cols-3"
      >
        {steps.map((item) => {
          const active = step === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setStep(item.id)}
              className={`inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg border px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary ${
                active
                  ? "border-brand-primary bg-brand-primary text-white"
                  : "border-border-default bg-surface text-ink-secondary hover:bg-subtle hover:text-ink"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {step === 1 ? (
        <WizardStepMetadata
          key={`step1-${submission.id}-${submission.status}`}
          mode="edit"
          taxonomies={taxonomies}
          submission={submission}
          isReadOnly={isReadOnly}
          onUpdated={handleMetadataUpdated}
          onLocked={handleLocked}
        />
      ) : null}

      {step === 2 ? (
        <WizardStepAssets
          submissionId={submission.id}
          assets={submission.assets ?? []}
          isReadOnly={isReadOnly}
          onAssetAdded={handleAssetAdded}
          onAssetRemoved={handleAssetRemoved}
          onGoNextStep={() => setStep(3)}
          onLocked={handleLocked}
        />
      ) : null}

      {step === 3 ? (
        <WizardStepDeclaration
          key={`step3-${submission.id}-${submission.status}`}
          submission={submission}
          indicators={taxonomies.classification_indicators}
          isVerifiedDeveloper={isVerifiedDeveloper}
          isReadOnly={isReadOnly}
          onDeclarationSaved={handleDeclarationSaved}
          onSubmitted={handleSubmitted}
          onLocked={handleLocked}
        />
      ) : null}
    </div>
  );
}
