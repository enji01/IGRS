"use client";

import { Bot, Eye, RefreshCw, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { FormAlert } from "@/components/ui/FormAlert";
import { parseBffError } from "@/lib/bff-error";
import {
  formatConfidencePercent,
  parseAiFindings,
  type AiResultItem,
  type EvaluatorSubmissionDetail,
} from "@/lib/validators/evaluator";
import type { SubmissionStatus } from "@/lib/validators/submission";

function severityLabel(severity: string): string {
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

export function WorkbenchAiPanel({
  submissionId,
  submissionStatus,
  aiResult,
  availableAssetIds,
  onInspectEvidenceAsset,
  onSessionExpired,
  onAiRetryTriggered,
}: {
  submissionId: number;
  submissionStatus: SubmissionStatus;
  aiResult: AiResultItem | null | undefined;
  availableAssetIds: Set<number>;
  onInspectEvidenceAsset: (assetId: number) => void;
  onSessionExpired?: () => void;
  onAiRetryTriggered: (
    updated: EvaluatorSubmissionDetail,
    feedbackMessage: string,
  ) => void;
}) {
  const [isRetrying, setIsRetrying] = useState(false);
  const [retryFeedback, setRetryFeedback] = useState<{
    variant: "success" | "danger";
    message: string;
  } | null>(null);

  async function handleRetryAi() {
    if (isRetrying) return;
    setIsRetrying(true);
    setRetryFeedback(null);

    try {
      const response = await fetch(`/api/submissions/${submissionId}/ai-retry`, {
        method: "POST",
      });
      if (!response.ok) {
        if (response.status === 401) {
          onSessionExpired?.();
          setRetryFeedback({
            variant: "danger",
            message: "Sesi login Anda berakhir. Silakan masuk kembali.",
          });
          return;
        }
        const parsed = await parseBffError(response);
        setRetryFeedback({
          variant: "danger",
          message: parsed.message,
        });
        return;
      }

      const payload = (await response.json()) as {
        data?: EvaluatorSubmissionDetail;
      };
      const successMsg =
        "Permintaan analisis ulang AI telah masuk ke antrean pemrosesan.";
      setRetryFeedback({
        variant: "success",
        message: successMsg,
      });
      if (payload.data) {
        onAiRetryTriggered(payload.data, successMsg);
      }
    } catch {
      setRetryFeedback({
        variant: "danger",
        message: "Gagal menghubungi server untuk memicu analisis ulang AI.",
      });
    } finally {
      setIsRetrying(false);
    }
  }

  const findings = parseAiFindings(aiResult?.findings ?? []);

  return (
    <div className="space-y-4">
      <div
        role="note"
        className="flex items-start gap-2.5 rounded-xl border border-state-warning/40 bg-state-warning-bg p-4 text-sm text-ink"
      >
        <TriangleAlert
          className="mt-0.5 h-5 w-5 shrink-0 text-state-warning"
          aria-hidden="true"
        />
        <div className="space-y-1">
          <p className="font-semibold text-state-warning">
            Preliminary — Rekomendasi AI Internal (Bukan Keputusan Resmi)
          </p>
          <p className="text-xs text-ink-secondary">
            Hasil pra-analisis AI hanya menjadi referensi pendamping dari teks dan screenshot. Klasifikasi usia resmi wajib ditetapkan secara manual oleh Evaluator berwenang.
          </p>
        </div>
      </div>

      {retryFeedback ? (
        <FormAlert
          variant={retryFeedback.variant}
          message={retryFeedback.message}
        />
      ) : null}

      <section className="space-y-4 rounded-xl border border-border-default bg-surface p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-default pb-3">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-brand-primary" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-ink">
              Ringkasan Pra-Analisis AI
            </h3>
          </div>

          {submissionStatus === "ai_unavailable" ? (
            <button
              type="button"
              disabled={isRetrying}
              onClick={handleRetryAi}
              className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-lg border border-border-default bg-surface px-3 text-xs font-semibold text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRetrying ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>
                {isRetrying ? "Mengantrekan..." : "Coba Analisis AI Ulang"}
              </span>
            </button>
          ) : null}
        </div>

        {!aiResult ? (
          <p className="text-sm text-ink-secondary">
            Hasil AI Pre-Rating belum tersedia untuk pengajuan ini.
          </p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-border-default bg-subtle p-3">
                <p className="text-xs font-medium text-ink-secondary">
                  Usulan Usia AI
                </p>
                <p className="mt-1 font-mono text-lg font-bold text-ink tabular-nums">
                  {aiResult.status === "completed" && aiResult.recommended_age_code
                    ? aiResult.recommended_age_code
                    : "AI Tidak Tersedia"}
                </p>
              </div>
              <div className="rounded-lg border border-border-default bg-subtle p-3">
                <p className="text-xs font-medium text-ink-secondary">
                  Tingkat Kepercayaan
                </p>
                <p className="mt-1 font-mono text-lg font-bold text-ink tabular-nums">
                  {aiResult.status === "completed"
                    ? formatConfidencePercent(aiResult.overall_confidence)
                    : "-"}
                </p>
              </div>
              <div className="rounded-lg border border-border-default bg-subtle p-3">
                <p className="text-xs font-medium text-ink-secondary">
                  Provider &amp; Model
                </p>
                <p className="mt-1 truncate font-mono text-xs font-semibold text-ink">
                  {aiResult.ai_provider} / {aiResult.ai_model_version}
                </p>
              </div>
            </div>

            {aiResult.uncertainty_notes ? (
              <div className="rounded-lg border border-border-default bg-subtle p-3 text-xs text-ink-secondary">
                <p className="font-semibold text-ink">Catatan Ketidakpastian:</p>
                <p className="mt-1">{aiResult.uncertainty_notes}</p>
              </div>
            ) : null}

            {findings.length > 0 ? (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-ink-secondary">
                  Temuan Indikator &amp; Bukti Screenshot Pemicu
                </h4>
                <div className="space-y-2">
                  {findings.map((finding) => {
                    const validEvidenceIds = finding.evidence_asset_ids.filter(
                      (assetId) => availableAssetIds.has(assetId),
                    );
                    return (
                      <div
                        key={finding.indicator_code}
                        className="rounded-lg border border-border-default bg-subtle p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-ink">
                            {finding.indicator_code}
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-md border px-2 py-0.5 font-medium ${
                                finding.detected
                                  ? "border-state-warning/30 bg-state-warning-bg text-state-warning"
                                  : "border-border-default bg-surface text-ink-secondary"
                              }`}
                            >
                              {finding.detected
                                ? `Terdeteksi (${severityLabel(finding.severity)})`
                                : "Tidak Terdeteksi"}
                            </span>
                            <span className="font-mono text-ink-secondary tabular-nums">
                              {formatConfidencePercent(finding.confidence_score)}
                            </span>
                          </div>
                        </div>

                        {finding.notes ? (
                          <p className="mt-1.5 text-ink-secondary">
                            {finding.notes}
                          </p>
                        ) : null}

                        {validEvidenceIds.length > 0 ? (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {validEvidenceIds.map((assetId) => (
                              <button
                                key={assetId}
                                type="button"
                                onClick={() => onInspectEvidenceAsset(assetId)}
                                className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-lg border border-border-default bg-surface px-2.5 text-xs font-semibold text-brand-primary hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                              >
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                <span className="font-mono tabular-nums">
                                  Lihat Bukti #{assetId}
                                </span>
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
