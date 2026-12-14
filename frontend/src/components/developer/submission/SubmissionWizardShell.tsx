"use client";

import { Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { SubmissionStatusBadge } from "@/components/developer/submission/SubmissionStatusBadge";
import { WizardStepAssets } from "@/components/developer/submission/WizardStepAssets";
import { WizardStepDeclaration } from "@/components/developer/submission/WizardStepDeclaration";
import { WizardStepMetadata } from "@/components/developer/submission/WizardStepMetadata";
import { FormAlert } from "@/components/ui/FormAlert";
import type {
  ContentDeclarationItem,
  GameAssetItem,
  SubmissionDetail,
  TaxonomiesData,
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
  const bannerRef = useRef<HTMLDivElement | null>(null);

  const isReadOnly = submission.status !== "draft" || isForceLocked;
  const gameTitle = submission.game_version?.game?.title ?? "Draft Game";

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
            Versi v{submission.game_version?.version_number ?? "1.0.0"} &middot;
            Percobaan #{submission.attempt_number}
          </p>
        </div>
      </section>

      {isReadOnly ? (
        <div
          ref={bannerRef}
          tabIndex={-1}
          className="flex items-start gap-3 rounded-xl border border-state-info/30 bg-state-info-bg p-4 text-sm text-state-info focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        >
          <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="space-y-0.5">
            <p className="font-semibold">Pengajuan Terkunci (Read-Only)</p>
            <p>
              {bannerMsg ??
                "Pengajuan sudah dikirim dan tidak dapat diubah lagi selama proses evaluasi berlangsung."}
            </p>
          </div>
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
