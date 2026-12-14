"use client";

import {
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  Lock,
  Play,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SubmissionStatusBadge } from "@/components/developer/submission/SubmissionStatusBadge";
import { DecisionConfirmModal } from "@/components/evaluator/DecisionConfirmModal";
import { DecisionHistoryTimeline } from "@/components/evaluator/DecisionHistoryTimeline";
import { IgrsAgeBadge } from "@/components/evaluator/IgrsAgeBadge";
import { WorkbenchAiPanel } from "@/components/evaluator/WorkbenchAiPanel";
import { WorkbenchMediaGallery } from "@/components/evaluator/WorkbenchMediaGallery";
import { FormAlert } from "@/components/ui/FormAlert";
import { parseBffError } from "@/lib/bff-error";
import {
  extractFirstFieldError,
  isSavedAssessmentComplete,
  saveAssessmentSchema,
  storeDecisionSchema,
  type EvaluationItem,
  type EvaluatorDecisionType,
  type EvaluatorSubmissionDetail,
  type EvaluatorWorkbenchBundle,
  type RatingDecisionItem,
} from "@/lib/validators/evaluator";
import type {
  ClassificationIndicatorItem,
  ContentSeverity,
} from "@/lib/validators/submission";

type LeftTabId = "summary" | "assets" | "ai" | "history";

interface EditableIndicatorRow {
  indicator_id: number;
  is_present: boolean;
  severity: ContentSeverity;
  evaluator_notes: string;
}

function buildInitialIndicatorRows(
  indicators: ClassificationIndicatorItem[],
  evaluation: EvaluationItem | null,
): EditableIndicatorRow[] {
  const existingByIndicator = new Map(
    (evaluation?.details ?? []).map((item) => [item.indicator_id, item]),
  );

  return indicators.map((indicator) => {
    const existing = existingByIndicator.get(indicator.id);
    return {
      indicator_id: indicator.id,
      is_present: existing?.is_present ?? false,
      severity: existing?.severity ?? "none",
      evaluator_notes: existing?.evaluator_notes ?? "",
    };
  });
}

function severityBadgeText(severity: ContentSeverity): string {
  switch (severity) {
    case "mild":
      return "Ringan";
    case "moderate":
      return "Sedang";
    case "strong":
      return "Berat";
    default:
      return "Tidak Ada";
  }
}

function gameModeLabel(mode?: string | null): string {
  switch (mode) {
    case "single_player":
      return "Single Player";
    case "multiplayer":
      return "Multiplayer";
    case "both":
      return "Single & Multiplayer";
    default:
      return "-";
  }
}

export function EvaluatorWorkbenchShell({
  initialBundle,
  currentUserId,
}: {
  initialBundle: EvaluatorWorkbenchBundle;
  currentUserId: number;
}) {
  const router = useRouter();
  const [bundle, setBundle] = useState<EvaluatorWorkbenchBundle>(initialBundle);
  const [activeTab, setActiveTab] = useState<LeftTabId>("summary");
  const [decisionSuccess, setDecisionSuccess] = useState<string | null>(null);
  const [aiRetrySuccess, setAiRetrySuccess] = useState<string | null>(null);
  const activeEvaluation =
    bundle.evaluation ?? bundle.submission.evaluation ?? null;
  const workbenchKey = `${bundle.submission.id}-${bundle.submission.status}-${activeEvaluation?.evaluator_id ?? "none"}`;

  return (
    <EvaluatorWorkbenchInner
      key={workbenchKey}
      bundle={bundle}
      activeEvaluation={activeEvaluation}
      currentUserId={currentUserId}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      decisionSuccess={decisionSuccess}
      onDecisionSuccess={setDecisionSuccess}
      aiRetrySuccess={aiRetrySuccess}
      onAiRetrySuccess={setAiRetrySuccess}
      onUpdateBundle={(updater) => {
        setBundle((prev) => updater(prev));
      }}
      onRefreshRoute={() => {
        router.refresh();
      }}
    />
  );
}

function EvaluatorWorkbenchInner({
  bundle,
  activeEvaluation,
  currentUserId,
  activeTab,
  onTabChange,
  decisionSuccess,
  onDecisionSuccess,
  aiRetrySuccess,
  onAiRetrySuccess,
  onUpdateBundle,
  onRefreshRoute,
}: {
  bundle: EvaluatorWorkbenchBundle;
  activeEvaluation: EvaluationItem | null;
  currentUserId: number;
  activeTab: LeftTabId;
  onTabChange: (tab: LeftTabId) => void;
  decisionSuccess: string | null;
  onDecisionSuccess: (message: string | null) => void;
  aiRetrySuccess: string | null;
  onAiRetrySuccess: (message: string | null) => void;
  onUpdateBundle: (
    updater: (prev: EvaluatorWorkbenchBundle) => EvaluatorWorkbenchBundle,
  ) => void;
  onRefreshRoute: () => void;
}) {
  const { submission, categories, indicators, decision_history } = bundle;
  const game = submission.game_version?.game;
  const version = submission.game_version;
  const studio = game?.developer_profile;
  const assets = submission.assets ?? [];
  const availableAssetIds = new Set(assets.map((item) => item.id));

  const [highlightedAssetId, setHighlightedAssetId] = useState<number | null>(
    null,
  );

  // Claim / Refresh feedback
  const [isClaiming, setIsClaiming] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSessionExpired, setIsSessionExpired] = useState(false);

  // Manual Assessment Form State (preserved cleanly across PUT saves)
  const [recommendedCategoryId, setRecommendedCategoryId] = useState<
    number | null
  >(activeEvaluation?.recommended_category_id ?? null);
  const [assessmentSummary, setAssessmentSummary] = useState(
    activeEvaluation?.assessment_summary ?? "",
  );
  const [indicatorRows, setIndicatorRows] = useState<EditableIndicatorRow[]>(
    () => buildInitialIndicatorRows(indicators, activeEvaluation),
  );
  const [isAssessmentDirty, setIsAssessmentDirty] = useState(false);
  const [isSavingAssessment, setIsSavingAssessment] = useState(false);
  const [assessmentError, setAssessmentError] = useState<string | null>(null);
  const [assessmentSuccess, setAssessmentSuccess] = useState<string | null>(
    null,
  );

  // Official Decision Form State
  const [decisionChoice, setDecisionChoice] =
    useState<EvaluatorDecisionType>("approved");
  const [officialCategoryId, setOfficialCategoryId] = useState<number | null>(
    activeEvaluation?.recommended_category_id ?? null,
  );
  const [decisionReason, setDecisionReason] = useState("");
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [isSubmittingDecision, setIsSubmittingDecision] = useState(false);

  const isPipelineProcessing =
    submission.status === "submitted" ||
    submission.status === "validation" ||
    submission.status === "ai_analysis";
  const isUnclaimed =
    submission.status === "waiting_for_review" ||
    submission.status === "ai_unavailable";
  const isClaimedBySelf =
    submission.status === "under_evaluation" &&
    activeEvaluation?.evaluator_id === currentUserId;
  const isClaimedByOther =
    submission.status === "under_evaluation" &&
    activeEvaluation !== null &&
    activeEvaluation.evaluator_id !== currentUserId;
  const isDecided =
    submission.status === "approved" ||
    submission.status === "revision_required" ||
    submission.status === "rejected";

  function handleInspectEvidenceAsset(assetId: number) {
    onTabChange("assets");
    setHighlightedAssetId(assetId);
  }

  async function handleRefreshWorkbench(options?: { preserveError?: boolean }) {
    if (isRefreshing) return;
    setIsRefreshing(true);
    if (!options?.preserveError) {
      setActionError(null);
      setIsSessionExpired(false);
    }

    try {
      const response = await fetch(`/api/evaluator/reviews/${submission.id}`);
      if (!response.ok) {
        if (response.status === 401) {
          setIsSessionExpired(true);
          setActionError("Sesi login Anda telah berakhir. Silakan masuk kembali.");
          return;
        }
        if (!options?.preserveError) {
          const parsed = await parseBffError(response);
          setActionError(parsed.message);
        }
        return;
      }
      const payload = (await response.json()) as {
        data?: EvaluatorWorkbenchBundle;
      };
      if (payload.data) {
        onUpdateBundle(() => payload.data!);
      }
      onRefreshRoute();
    } catch {
      if (!options?.preserveError) {
        setActionError("Gagal menghubungi server untuk menyegarkan status pengajuan.");
      }
    } finally {
      setIsRefreshing(false);
    }
  }

  async function handleClaimStart() {
    if (isClaiming) return;
    setIsClaiming(true);
    setActionError(null);
    onAiRetrySuccess(null);
    setIsSessionExpired(false);

    try {
      const response = await fetch(
        `/api/evaluator/reviews/${submission.id}/start`,
        { method: "POST" },
      );
      if (!response.ok) {
        if (response.status === 401) {
          setIsSessionExpired(true);
          setActionError("Sesi login Anda berakhir. Silakan masuk kembali.");
          return;
        }
        const parsed = await parseBffError(response);
        setActionError(parsed.message);
        if (response.status === 409) {
          await handleRefreshWorkbench({ preserveError: true });
        }
        return;
      }

      const payload = (await response.json()) as {
        data?: EvaluatorSubmissionDetail;
      };
      if (payload.data) {
        const nextSub = payload.data;
        onUpdateBundle((prev) => ({
          ...prev,
          submission: nextSub,
          evaluation: nextSub.evaluation ?? prev.evaluation,
        }));
      }
      onRefreshRoute();
    } catch {
      setActionError("Gagal mengklaim pengajuan untuk evaluasi.");
    } finally {
      setIsClaiming(false);
    }
  }

  function updateIndicatorRow(
    indicatorId: number,
    patch: Partial<EditableIndicatorRow>,
  ) {
    setIsAssessmentDirty(true);
    setAssessmentSuccess(null);
    setAssessmentError(null);
    setIndicatorRows((prev) =>
      prev.map((row) => {
        if (row.indicator_id !== indicatorId) return row;
        const next = { ...row, ...patch };
        if (!next.is_present) {
          next.severity = "none";
        } else if (next.severity === "none") {
          next.severity = "mild";
        }
        return next;
      }),
    );
  }

  async function handleSaveAssessment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSavingAssessment) return;
    setAssessmentError(null);
    setAssessmentSuccess(null);
    setIsSessionExpired(false);

    const payloadCandidate = {
      recommended_category_id: recommendedCategoryId,
      assessment_summary: assessmentSummary.trim() ? assessmentSummary.trim() : null,
      details: indicatorRows.map((row) => ({
        indicator_id: row.indicator_id,
        is_present: row.is_present,
        severity: row.is_present ? row.severity : ("none" as const),
        evaluator_notes: row.evaluator_notes.trim()
          ? row.evaluator_notes.trim()
          : null,
      })),
    };

    const parsedSchema = saveAssessmentSchema.safeParse(payloadCandidate);
    if (!parsedSchema.success) {
      const flattened = parsedSchema.error.flatten().fieldErrors;
      setAssessmentError(
        extractFirstFieldError(flattened) ??
          "Periksa kembali rincian penilaian indikator IGRS.",
      );
      return;
    }

    setIsSavingAssessment(true);
    try {
      const response = await fetch(
        `/api/evaluator/reviews/${submission.id}/assessment`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsedSchema.data),
        },
      );
      if (!response.ok) {
        if (response.status === 401) {
          setIsSessionExpired(true);
          setAssessmentError("Sesi login Anda berakhir. Silakan masuk kembali.");
          return;
        }
        const parsedErr = await parseBffError(response);
        setAssessmentError(
          extractFirstFieldError(parsedErr.fieldErrors) ?? parsedErr.message,
        );
        return;
      }

      const body = (await response.json()) as { data?: EvaluationItem };
      if (body.data) {
        const savedEval = body.data;
        onUpdateBundle((prev) => ({
          ...prev,
          evaluation: savedEval,
          submission: {
            ...prev.submission,
            evaluation: savedEval,
          },
        }));
      }
      setIsAssessmentDirty(false);
      setAssessmentSuccess("Draf penilaian manual berhasil disimpan.");
      onRefreshRoute();
    } catch {
      setAssessmentError("Gagal menghubungi server saat menyimpan penilaian.");
    } finally {
      setIsSavingAssessment(false);
    }
  }

  function handleDecisionTypeChange(nextType: EvaluatorDecisionType) {
    setDecisionChoice(nextType);
    setDecisionError(null);
    if (nextType !== "approved") {
      setOfficialCategoryId(null);
    } else if (officialCategoryId === null && recommendedCategoryId !== null) {
      setOfficialCategoryId(recommendedCategoryId);
    }
  }

  function handleOpenDecisionModal(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDecisionError(null);
    onDecisionSuccess(null);

    if (decisionChoice === "approved") {
      if (
        isAssessmentDirty ||
        !isSavedAssessmentComplete(activeEvaluation, indicators)
      ) {
        setDecisionError(
          "Simpan penilaian seluruh indikator IGRS terlebih dahulu sebelum menerbitkan persetujuan resmi.",
        );
        return;
      }
    }

    const candidate = {
      decision: decisionChoice,
      age_category_id: decisionChoice === "approved" ? officialCategoryId : null,
      decision_reason: decisionReason,
    };

    const parsedSchema = storeDecisionSchema.safeParse(candidate);
    if (!parsedSchema.success) {
      const flattened = parsedSchema.error.flatten().fieldErrors;
      setDecisionError(
        extractFirstFieldError(flattened) ??
          "Lengkapi kategori usia dan alasan keputusan minimal 10 karakter.",
      );
      return;
    }

    setIsConfirmModalOpen(true);
  }

  async function handleConfirmDecision(): Promise<boolean> {
    if (isSubmittingDecision) return false;
    setIsSubmittingDecision(true);
    setDecisionError(null);
    onAiRetrySuccess(null);

    try {
      const response = await fetch(
        `/api/evaluator/reviews/${submission.id}/decision`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision: decisionChoice,
            age_category_id:
              decisionChoice === "approved" ? officialCategoryId : null,
            decision_reason: decisionReason.trim(),
          }),
        },
      );

      if (!response.ok) {
        if (response.status === 401) {
          setIsSessionExpired(true);
          setIsConfirmModalOpen(false);
          setDecisionError("Sesi login Anda berakhir. Silakan masuk kembali.");
          return false;
        }
        const parsedErr = await parseBffError(response);
        setIsConfirmModalOpen(false);
        setDecisionError(
          extractFirstFieldError(parsedErr.fieldErrors) ?? parsedErr.message,
        );
        return false;
      }

      const body = (await response.json()) as {
        data?: {
          submission: EvaluatorSubmissionDetail;
          evaluation: EvaluationItem;
          decision: RatingDecisionItem;
        };
      };

      setIsConfirmModalOpen(false);
      if (body.data) {
        const resultData = body.data;
        onUpdateBundle((prev) => ({
          ...prev,
          submission: {
            ...prev.submission,
            ...resultData.submission,
          },
          evaluation: resultData.evaluation,
          decision_history: [resultData.decision, ...prev.decision_history],
        }));
      }
      onDecisionSuccess("Keputusan resmi berhasil ditetapkan.");
      onRefreshRoute();
      return true;
    } catch {
      setIsConfirmModalOpen(false);
      setDecisionError("Gagal terhubung ke server saat menetapkan keputusan.");
      return false;
    } finally {
      setIsSubmittingDecision(false);
    }
  }

  const declarationMap = new Map(
    (submission.content_declaration?.details ?? []).map((item) => [
      item.indicator_id,
      item,
    ]),
  );

  const selectedOfficialCategory =
    categories.find((cat) => cat.id === officialCategoryId) ?? null;

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-border-default bg-surface p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-xl font-bold text-ink">
                {game?.title ?? `Pengajuan #${submission.id}`}
              </h2>
              <SubmissionStatusBadge status={submission.status} />
              {game?.official_age_category ? (
                <IgrsAgeBadge code={game.official_age_category.code} />
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary">
              <span>
                Studio:{" "}
                <strong className="font-semibold text-ink">
                  {studio?.studio_name ?? "Studio Tidak Tersedia"}
                </strong>
              </span>
              <span className="font-mono tabular-nums">
                Versi v{version?.version_number ?? "1.0.0"} (Percobaan #{submission.attempt_number})
              </span>
            </div>
          </div>

          <Link
            href="/evaluator/queue"
            className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center justify-center rounded-lg border border-border-default bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            Kembali ke Antrean
          </Link>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Panel Kiri: Scrollable Evidence & Inspection */}
        <div className="min-w-0 space-y-4 lg:col-span-7">
          <div
            role="tablist"
            aria-label="Panel bukti pengajuan"
            className="grid grid-cols-2 gap-1.5 rounded-xl border border-border-default bg-surface p-1.5 shadow-xs sm:grid-cols-4"
          >
            {(
              [
                { id: "summary", label: "Ringkasan & Deklarasi" },
                { id: "assets", label: `Aset & Video (${assets.length})` },
                { id: "ai", label: "Hasil AI Pre-Rating" },
                {
                  id: "history",
                  label: `Riwayat (${decision_history.length})`,
                },
              ] as const
            ).map((tab, index, tabList) => {
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`workbench-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-controls={`workbench-tabpanel-${tab.id}`}
                  onClick={() => onTabChange(tab.id)}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowRight") {
                      event.preventDefault();
                      const next = tabList[(index + 1) % tabList.length];
                      onTabChange(next.id);
                    } else if (event.key === "ArrowLeft") {
                      event.preventDefault();
                      const prev =
                        tabList[(index - 1 + tabList.length) % tabList.length];
                      onTabChange(prev.id);
                    }
                  }}
                  className={`min-h-11 sm:min-h-10 rounded-lg px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary ${
                    isSelected
                      ? "bg-brand-primary text-white"
                      : "text-ink-secondary hover:bg-subtle hover:text-ink"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div
            id={`workbench-tabpanel-${activeTab}`}
            role="tabpanel"
            aria-labelledby={`workbench-tab-${activeTab}`}
          >
          {activeTab === "summary" ? (
            <div className="space-y-4">
              <section className="space-y-3 rounded-xl border border-border-default bg-surface p-4 shadow-xs sm:p-5">
                <h3 className="text-sm font-semibold text-ink">
                  Informasi &amp; Deskripsi Game
                </h3>
                <p className="whitespace-pre-wrap text-sm text-ink-secondary">
                  {game?.description ?? "-"}
                </p>

                <dl className="grid gap-3 border-t border-border-default pt-3 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-ink-secondary">Penerbit</dt>
                    <dd className="font-medium text-ink">
                      {game?.publisher_name || "-"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink-secondary">Mode &amp; Bahasa</dt>
                    <dd className="font-medium text-ink">
                      {gameModeLabel(game?.game_mode)} • {game?.primary_language ?? "-"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink-secondary">Genre</dt>
                    <dd className="font-medium text-ink">
                      {(game?.genres ?? []).map((g) => g.name).join(", ") || "-"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink-secondary">Platform Target</dt>
                    <dd className="font-medium text-ink">
                      {(game?.platforms ?? []).map((p) => p.name).join(", ") || "-"}
                    </dd>
                  </div>
                </dl>

                {version?.changelog ? (
                  <div className="rounded-lg border border-border-default bg-subtle p-3 text-xs">
                    <p className="font-semibold text-ink">Catatan Perubahan Versi:</p>
                    <p className="mt-1 whitespace-pre-wrap text-ink-secondary">
                      {version.changelog}
                    </p>
                  </div>
                ) : null}
              </section>

              <section className="space-y-3 rounded-xl border border-border-default bg-surface p-4 shadow-xs sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-ink">
                    Deklarasi Konten oleh Developer
                  </h3>
                  {submission.content_declaration?.confirmed_accurate ? (
                    <span className="rounded-md border border-state-success/30 bg-state-success-bg px-2 py-0.5 text-xs font-semibold text-state-success">
                      Terkonfirmasi Akurat
                    </span>
                  ) : null}
                </div>

                {submission.content_declaration?.additional_notes ? (
                  <div className="rounded-lg border border-border-default bg-subtle p-3 text-xs text-ink-secondary">
                    <strong className="text-ink">Catatan Tambahan Developer:</strong>{" "}
                    {submission.content_declaration.additional_notes}
                  </div>
                ) : null}

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-border-default text-ink-secondary">
                        <th className="py-2 pr-3 font-semibold">Indikator IGRS</th>
                        <th className="py-2 pr-3 font-semibold">Status</th>
                        <th className="py-2 pr-3 font-semibold">Tingkat</th>
                        <th className="py-2 font-semibold">Catatan Developer</th>
                      </tr>
                    </thead>
                    <tbody>
                      {indicators.map((indicator) => {
                        const detail = declarationMap.get(indicator.id);
                        return (
                          <tr
                            key={indicator.id}
                            className="border-b border-border-default/70 last:border-b-0"
                          >
                            <td className="py-2.5 pr-3 font-medium text-ink">
                              {indicator.name}
                            </td>
                            <td className="py-2.5 pr-3">
                              <span
                                className={`inline-block rounded-md border px-2 py-0.5 font-medium ${
                                  detail?.is_present
                                    ? "border-state-warning/30 bg-state-warning-bg text-state-warning"
                                    : "border-border-default bg-subtle text-ink-secondary"
                                }`}
                              >
                                {detail?.is_present ? "Ada" : "Tidak Ada"}
                              </span>
                            </td>
                            <td className="py-2.5 pr-3 text-ink-secondary">
                              {detail ? severityBadgeText(detail.severity) : "Tidak Ada"}
                            </td>
                            <td className="py-2.5 text-ink-secondary">
                              {detail?.developer_notes || "-"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          ) : null}

          {activeTab === "assets" ? (
            <WorkbenchMediaGallery
              assets={assets}
              highlightedAssetId={highlightedAssetId}
            />
          ) : null}

          {activeTab === "ai" ? (
            <WorkbenchAiPanel
              submissionId={submission.id}
              submissionStatus={submission.status}
              aiResult={submission.ai_result}
              availableAssetIds={availableAssetIds}
              onInspectEvidenceAsset={handleInspectEvidenceAsset}
              onSessionExpired={() => {
                setIsSessionExpired(true);
                setActionError(
                  "Sesi login Anda berakhir. Silakan masuk kembali.",
                );
              }}
              onAiRetryTriggered={(updatedSub, feedbackMessage) => {
                onUpdateBundle((prev) => {
                  const prevGame = prev.submission.game_version?.game;
                  const nextGame = updatedSub.game_version?.game;
                  const mergedGame = nextGame
                    ? {
                        ...prevGame,
                        ...nextGame,
                        official_age_category:
                          nextGame.official_age_category ??
                          prevGame?.official_age_category ??
                          null,
                        developer_profile:
                          nextGame.developer_profile ??
                          prevGame?.developer_profile ??
                          null,
                      }
                    : prevGame;

                  const mergedVersion = updatedSub.game_version
                    ? {
                        ...prev.submission.game_version,
                        ...updatedSub.game_version,
                        game: mergedGame,
                      }
                    : prev.submission.game_version;

                  return {
                    ...prev,
                    submission: {
                      ...prev.submission,
                      ...updatedSub,
                      game_version: mergedVersion,
                      evaluation:
                        updatedSub.evaluation ?? prev.submission.evaluation,
                    },
                  };
                });
                onAiRetrySuccess(feedbackMessage);
                onRefreshRoute();
              }}
            />
          ) : null}

          {activeTab === "history" ? (
            <DecisionHistoryTimeline decisions={decision_history} />
          ) : null}
          </div>
        </div>

        {/* Panel Kanan: Sticky Assessment & Official Decision */}
        <aside className="min-w-0 space-y-4 lg:col-span-5 lg:sticky lg:top-20 lg:self-start workbench-sticky-panel">
          {actionError ? (
            <div className="space-y-2 rounded-xl border border-border-default bg-surface p-4 shadow-xs">
              <FormAlert variant="danger" message={actionError} />
              {isSessionExpired ? (
                <Link
                  href={`/login?redirect=/evaluator/reviews/${submission.id}`}
                  className="inline-flex min-h-11 sm:min-h-10 items-center rounded-lg bg-brand-primary px-3 text-xs font-semibold text-white"
                >
                  Masuk Kembali
                </Link>
              ) : null}
            </div>
          ) : null}

          {aiRetrySuccess ? (
            <FormAlert variant="success" message={aiRetrySuccess} />
          ) : null}

          {decisionSuccess ? (
            <FormAlert variant="success" message={decisionSuccess} />
          ) : null}

          {isPipelineProcessing ? (
            <section className="space-y-3 rounded-xl border border-border-default bg-surface p-5 shadow-xs">
              <h3 className="text-base font-bold text-ink">
                Pra-Analisis AI Sedang Berjalan
              </h3>
              <FormAlert
                variant="info"
                message="Pengajuan sedang diproses sistem pra-analisis AI. Tombol klaim evaluasi akan aktif otomatis setelah status berubah menjadi Menunggu Evaluator atau Antrean Manual."
              />
              <button
                type="button"
                disabled={isRefreshing}
                onClick={() => void handleRefreshWorkbench()}
                className="inline-flex min-h-11 sm:min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                <span>
                  {isRefreshing ? "Menyegarkan..." : "Segarkan Status"}
                </span>
              </button>
            </section>
          ) : null}

          {isUnclaimed ? (
            <section className="space-y-4 rounded-xl border border-border-default bg-surface p-5 shadow-xs">
              <div className="space-y-1">
                <h3 className="text-base font-bold text-ink">
                  Klaim Pengajuan untuk Evaluasi
                </h3>
                <p className="text-xs text-ink-secondary">
                  Klaim pengajuan ini agar terkunci pada akun Anda sebelum mengisi penilaian manual dan menetapkan klasifikasi resmi IGRS.
                </p>
              </div>
              <button
                type="button"
                disabled={isClaiming}
                onClick={handleClaimStart}
                className="inline-flex min-h-11 sm:min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-60"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isClaiming ? "Memulai Klaim..." : "Mulai Evaluasi (Klaim)"}
                </span>
              </button>
            </section>
          ) : null}

          {isClaimedByOther ? (
            <section className="space-y-3 rounded-xl border border-state-warning/40 bg-state-warning-bg p-5 shadow-xs">
              <div className="flex items-center gap-2 text-state-warning">
                <Lock className="h-5 w-5 shrink-0" aria-hidden="true" />
                <h3 className="text-base font-bold">Sedang Ditinjau Evaluator Lain</h3>
              </div>
              <p className="text-sm text-ink">
                Pengajuan ini sedang diklaim dan dinilai oleh{" "}
                <strong>
                  {activeEvaluation.evaluator?.full_name ?? "Evaluator Lain"}
                </strong>{" "}
                (@{activeEvaluation.evaluator?.username ?? "evaluator"}). Panel penilaian dan keputusan dikunci read-only untuk mencegah konflik evaluasi ganda.
              </p>
            </section>
          ) : null}

          {isDecided ? (
            <section className="space-y-4 rounded-xl border border-border-default bg-surface p-5 shadow-xs">
              <div className="flex items-center gap-2 text-brand-primary">
                <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                <h3 className="text-base font-bold text-ink">
                  Evaluasi Selesai (Read-Only)
                </h3>
              </div>
              {game?.official_age_category ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-ink-secondary">
                    {submission.status === "approved"
                      ? "Klasifikasi Resmi IGRS:"
                      : "Klasifikasi Terbit Game (Versi Sebelumnya):"}
                  </span>
                  <IgrsAgeBadge code={game.official_age_category.code} size="md" />
                </div>
              ) : null}
              <DecisionHistoryTimeline
                decisions={decision_history.slice(0, 3)}
                showFeedbackNote={false}
              />
            </section>
          ) : null}

          {isClaimedBySelf ? (
            <div className="space-y-5">
              {/* Manual Assessment Form */}
              <form
                onSubmit={handleSaveAssessment}
                className="space-y-4 rounded-xl border border-border-default bg-surface p-5 shadow-xs"
              >
                <div className="flex items-center gap-2 border-b border-border-default pb-3">
                  <ClipboardCheck
                    className="h-4 w-4 text-brand-primary"
                    aria-hidden="true"
                  />
                  <h3 className="text-sm font-bold text-ink">
                    1. Penilaian Manual Indikator IGRS
                  </h3>
                </div>

                {assessmentError ? (
                  <FormAlert variant="danger" message={assessmentError} />
                ) : null}
                {assessmentSuccess ? (
                  <FormAlert variant="success" message={assessmentSuccess} />
                ) : null}

                <div className="space-y-1.5">
                  <label
                    htmlFor="eval-recommended-category"
                    className="block text-xs font-semibold text-ink-secondary"
                  >
                    Catatan Usulan Kategori (Sementara)
                  </label>
                  <select
                    id="eval-recommended-category"
                    value={recommendedCategoryId ?? ""}
                    disabled={isSavingAssessment}
                    onChange={(event) => {
                      setIsAssessmentDirty(true);
                      setAssessmentSuccess(null);
                      const val = event.target.value;
                      setRecommendedCategoryId(val ? Number(val) : null);
                    }}
                    className="min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                  >
                    <option value="">-- Pilih Catatan Usulan Usia --</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.code} — {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="eval-assessment-summary"
                    className="block text-xs font-semibold text-ink-secondary"
                  >
                    Ringkasan Temuan Evaluator
                  </label>
                  <textarea
                    id="eval-assessment-summary"
                    rows={3}
                    maxLength={5000}
                    value={assessmentSummary}
                    disabled={isSavingAssessment}
                    onChange={(event) => {
                      setIsAssessmentDirty(true);
                      setAssessmentSuccess(null);
                      setAssessmentSummary(event.target.value);
                    }}
                    placeholder="Catat hasil peninjauan video gameplay, screenshot, dan deklarasi..."
                    className="w-full rounded-lg border border-border-default bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                  />
                </div>

                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-ink-secondary">
                    Daftar Indikator IGRS ({indicators.length})
                  </p>
                  <div className="space-y-2.5">
                    {indicators.map((indicator) => {
                      const row = indicatorRows.find(
                        (item) => item.indicator_id === indicator.id,
                      ) ?? {
                        indicator_id: indicator.id,
                        is_present: false,
                        severity: "none" as const,
                        evaluator_notes: "",
                      };
                      return (
                        <div
                          key={indicator.id}
                          className="space-y-2 rounded-lg border border-border-default bg-subtle p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-ink">
                              {indicator.name}
                            </span>
                            <label className="inline-flex min-h-11 sm:min-h-10 cursor-pointer items-center gap-2 text-xs font-medium text-ink">
                              <input
                                type="checkbox"
                                checked={row.is_present}
                                disabled={isSavingAssessment}
                                onChange={(event) =>
                                  updateIndicatorRow(indicator.id, {
                                    is_present: event.target.checked,
                                  })
                                }
                                className="h-4 w-4 rounded border-border-default text-brand-primary focus-visible:outline-2 focus-visible:outline-brand-primary"
                              />
                              <span>Ditemukan</span>
                            </label>
                          </div>

                          {row.is_present ? (
                            <div className="grid gap-2 sm:grid-cols-2">
                              <select
                                aria-label={`Tingkat keparahan ${indicator.name}`}
                                value={row.severity}
                                disabled={isSavingAssessment}
                                onChange={(event) =>
                                  updateIndicatorRow(indicator.id, {
                                    severity: event.target.value as ContentSeverity,
                                  })
                                }
                                className="min-h-11 sm:min-h-10 rounded-lg border border-border-default bg-surface px-2.5 text-xs text-ink"
                              >
                                <option value="mild">Ringan</option>
                                <option value="moderate">Sedang</option>
                                <option value="strong">Berat</option>
                              </select>
                              <input
                                type="text"
                                aria-label={`Catatan ${indicator.name}`}
                                maxLength={1000}
                                value={row.evaluator_notes}
                                disabled={isSavingAssessment}
                                onChange={(event) =>
                                  updateIndicatorRow(indicator.id, {
                                    evaluator_notes: event.target.value,
                                  })
                                }
                                placeholder="Catatan temuan spesifik..."
                                className="min-h-11 sm:min-h-10 rounded-lg border border-border-default bg-surface px-2.5 text-xs text-ink"
                              />
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSavingAssessment}
                  className="inline-flex min-h-11 sm:min-h-10 w-full items-center justify-center rounded-lg border border-brand-primary bg-surface px-4 text-sm font-semibold text-brand-primary hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-60"
                >
                  {isSavingAssessment
                    ? "Menyimpan Draf Penilaian..."
                    : "Simpan Draf Penilaian"}
                </button>
              </form>

              {/* Official Rating Decision Form */}
              <form
                onSubmit={handleOpenDecisionModal}
                className="space-y-4 rounded-xl border border-border-default bg-surface p-5 shadow-xs"
              >
                <div className="flex items-center gap-2 border-b border-border-default pb-3">
                  <FileCheck2
                    className="h-4 w-4 text-brand-primary"
                    aria-hidden="true"
                  />
                  <h3 className="text-sm font-bold text-ink">
                    2. Tetapkan Keputusan Resmi
                  </h3>
                </div>

                {decisionError ? (
                  <FormAlert variant="danger" message={decisionError} />
                ) : null}

                <fieldset className="space-y-2">
                  <legend className="text-xs font-semibold text-ink-secondary">
                    Pilih Jenis Keputusan
                  </legend>
                  <div className="grid gap-2">
                    {[
                      {
                        value: "approved" as const,
                        label: "Setujui & Tetapkan Klasifikasi Resmi",
                      },
                      {
                        value: "revision_required" as const,
                        label: "Minta Revisi ke Developer",
                      },
                      {
                        value: "rejected" as const,
                        label: "Tolak Pengajuan",
                      },
                    ].map((opt) => (
                      <label
                        key={opt.value}
                        className={`flex min-h-11 sm:min-h-10 cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                          decisionChoice === opt.value
                            ? "border-brand-primary bg-state-info-bg text-brand-primary"
                            : "border-border-default bg-surface text-ink hover:bg-subtle"
                        }`}
                      >
                        <input
                          type="radio"
                          name="official-decision"
                          value={opt.value}
                          checked={decisionChoice === opt.value}
                          onChange={() => handleDecisionTypeChange(opt.value)}
                          className="h-4 w-4 text-brand-primary"
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                {decisionChoice === "approved" ? (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="official-age-category"
                      className="block text-xs font-semibold text-ink-secondary"
                    >
                      Kategori Usia Resmi Keputusan
                    </label>
                    <select
                      id="official-age-category"
                      value={officialCategoryId ?? ""}
                      onChange={(event) => {
                        setDecisionError(null);
                        const val = event.target.value;
                        setOfficialCategoryId(val ? Number(val) : null);
                      }}
                      className="min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                    >
                      <option value="">-- Pilih Kategori IGRS Resmi --</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.code} — {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}

                <div className="space-y-1.5">
                  <label
                    htmlFor="official-decision-reason"
                    className="block text-xs font-semibold text-ink-secondary"
                  >
                    Alasan Keputusan Resmi (Minimal 10 Karakter)
                  </label>
                  <textarea
                    id="official-decision-reason"
                    rows={3}
                    maxLength={5000}
                    value={decisionReason}
                    onChange={(event) => {
                      setDecisionError(null);
                      setDecisionReason(event.target.value);
                    }}
                    placeholder="Jelaskan dasar keputusan resmi berdasarkan bukti media dan indikator IGRS..."
                    className="w-full rounded-lg border border-border-default bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                  />
                </div>

                <button
                  type="submit"
                  className="inline-flex min-h-11 sm:min-h-10 w-full items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                >
                  Terbitkan Keputusan
                </button>
              </form>
            </div>
          ) : null}
        </aside>
      </div>

      <DecisionConfirmModal
        isOpen={isConfirmModalOpen}
        isSubmitting={isSubmittingDecision}
        gameTitle={game?.title ?? `Pengajuan #${submission.id}`}
        decision={decisionChoice}
        selectedCategory={selectedOfficialCategory}
        decisionReason={decisionReason.trim()}
        onCancel={() => setIsConfirmModalOpen(false)}
        onConfirm={handleConfirmDecision}
      />
    </div>
  );
}
