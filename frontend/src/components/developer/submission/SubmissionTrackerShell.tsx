"use client";

import {
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Edit3,
  FileText,
  GitBranch,
  Image as ImageIcon,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SubmissionStatusBadge } from "@/components/developer/submission/SubmissionStatusBadge";
import { DecisionHistoryTimeline } from "@/components/evaluator/DecisionHistoryTimeline";
import { IgrsAgeBadge } from "@/components/evaluator/IgrsAgeBadge";
import { FormAlert } from "@/components/ui/FormAlert";
import { parseBffError } from "@/lib/bff-error";
import {
  formatConfidencePercent,
  parseAiFindings,
} from "@/lib/validators/evaluator";
import type { SubmissionTrackerData } from "@/lib/validators/notification";
import type { SubmissionDetail, SubmissionStatus } from "@/lib/validators/submission";

function resolveWorkflowStageIndex(status: SubmissionStatus): number {
  switch (status) {
    case "draft":
      return 0;
    case "submitted":
    case "validation":
      return 1;
    case "ai_analysis":
      return 2;
    case "waiting_for_review":
    case "ai_unavailable":
    case "under_evaluation":
      return 3;
    case "revision_required":
    case "approved":
    case "rejected":
      return 4;
  }
}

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

export function SubmissionTrackerShell({
  initialTracker,
  isVerifiedDeveloper,
}: {
  initialTracker: SubmissionTrackerData;
  isVerifiedDeveloper: boolean;
}) {
  const router = useRouter();
  const [isCreatingRevision, setIsCreatingRevision] = useState(false);
  const [revisionError, setRevisionError] = useState<string | null>(null);
  const [isSessionExpired, setIsSessionExpired] = useState(false);

  const { submission, ai_result: aiResult, latest_ai_job: latestAiJob } =
    initialTracker;
  const game = submission.game_version?.game;
  const assets = submission.assets ?? [];
  const findings = aiResult ? parseAiFindings(aiResult.findings) : [];
  const stageIndex = resolveWorkflowStageIndex(submission.status);
  const stages = [
    "Draft Studio",
    "Dikirim & Validasi",
    "Pra-Analisis AI",
    "Evaluasi Evaluator",
    "Keputusan Resmi",
  ];

  async function handleCreateRevision() {
    if (isCreatingRevision || !isVerifiedDeveloper) return;
    setIsCreatingRevision(true);
    setRevisionError(null);
    setIsSessionExpired(false);

    try {
      const response = await fetch(
        `/api/developer/submissions/${submission.id}/revisions`,
        { method: "POST" },
      );
      if (!response.ok) {
        if (response.status === 401) {
          setIsSessionExpired(true);
          setRevisionError(
            "Sesi login Anda berakhir. Silakan masuk kembali untuk membuat revisi.",
          );
          return;
        }
        const parsed = await parseBffError(response);
        setRevisionError(parsed.message);
        return;
      }

      const payload = (await response.json()) as { data?: SubmissionDetail };
      if (payload.data?.id) {
        router.push(`/developer/submissions/${payload.data.id}/edit`);
        return;
      }
      router.refresh();
    } catch {
      setRevisionError("Gagal menghubungi server untuk membuat draft revisi.");
    } finally {
      setIsCreatingRevision(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="space-y-4 rounded-xl border border-border-default bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-border-default pb-4 sm:flex-row sm:items-start">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">
                {game?.title ?? `Pengajuan #${submission.id}`}
              </h1>
              <SubmissionStatusBadge status={submission.status} />
              {game?.official_age_category ? (
                <IgrsAgeBadge code={game.official_age_category.code} />
              ) : null}
            </div>
            <p className="font-mono text-xs text-ink-secondary tabular-nums">
              Versi {submission.game_version?.version_number ?? "-"} &middot;
              Percobaan #{submission.attempt_number} &middot; ID #{submission.id}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {game ? (
              <Link
                href={`/developer/games/${game.id}/versions`}
                className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-lg border border-border-default bg-surface px-3.5 text-sm font-semibold text-ink hover:bg-subtle"
              >
                <GitBranch className="h-4 w-4" aria-hidden="true" />
                <span>Kelola Versi &amp; Rilis</span>
              </Link>
            ) : null}

            {submission.status === "draft" ? (
              <Link
                href={`/developer/submissions/${submission.id}/edit`}
                className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover"
              >
                <Edit3 className="h-4 w-4" aria-hidden="true" />
                <span>Lanjutkan Draft</span>
              </Link>
            ) : null}

            {submission.status === "revision_required" && isVerifiedDeveloper ? (
              <button
                type="button"
                disabled={isCreatingRevision}
                onClick={() => void handleCreateRevision()}
                className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-4 w-4 ${isCreatingRevision ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                <span>
                  {isCreatingRevision
                    ? "Membuat Revisi..."
                    : "Buat Revisi Baru"}
                </span>
              </button>
            ) : null}
          </div>
        </div>

        <ol
          aria-label="Tahapan Status Pengajuan"
          className="grid grid-cols-2 gap-2 sm:grid-cols-5"
        >
          {stages.map((label, idx) => {
            const isCompleted = idx < stageIndex;
            const isCurrent = idx === stageIndex;

            return (
              <li
                key={label}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold ${
                  isCurrent
                    ? "border-brand-primary bg-subtle text-brand-primary"
                    : isCompleted
                      ? "border-state-success/30 bg-state-success-bg text-state-success"
                      : "border-border-default bg-surface text-ink-muted"
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </li>
            );
          })}
        </ol>

        {submission.status === "draft" ? (
          <FormAlert
            variant="info"
            message="Pengajuan ini masih berstatus Draft. Lengkapi aset dan deklarasi melalui Submission Wizard sebelum mengirimkannya ke antrean verifikasi."
          />
        ) : null}

        {revisionError ? (
          <div className="space-y-2">
            <FormAlert variant="danger" message={revisionError} />
            {isSessionExpired ? (
              <Link
                href={`/login?redirect=${encodeURIComponent(`/developer/submissions/${submission.id}`)}`}
                className="inline-flex min-h-10 items-center rounded-lg bg-brand-primary px-4 text-xs font-semibold text-white hover:bg-brand-hover"
              >
                Masuk Kembali
              </Link>
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="space-y-4 rounded-xl border border-state-warning/40 bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-default pb-3">
          <div className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-state-warning" aria-hidden="true" />
            <h2 className="text-base font-bold text-ink">
              Hasil Pra-Analisis AI (Internal &amp; Non-Resmi)
            </h2>
          </div>
          {aiResult?.recommended_age_code ? (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-state-info/30 bg-state-info-bg px-2.5 py-1 text-xs font-semibold text-state-info">
              Usulan Awal AI: {aiResult.recommended_age_code}
            </span>
          ) : null}
        </div>

        <FormAlert
          variant="warning"
          title="Hasil Pra-Analisis AI (Internal & Non-Resmi — Bukan Keputusan Klasifikasi Resmi IGRS)"
          message="Rekomendasi AI hanya membantu pemetaan awal konten dari teks & screenshot. Kategori usia resmi game hanya dapat ditetapkan oleh Evaluator berwenang."
        />

        {submission.status === "ai_unavailable" ||
        (latestAiJob?.status === "failed_fallback" && !aiResult) ? (
          <div className="rounded-lg border border-state-warning/30 bg-state-warning-bg p-3.5 text-sm text-state-warning">
            Layanan pra-analisis AI sedang tidak tersedia untuk pengajuan ini. Sesuai kebijakan <strong>RULE-04</strong>, pengajuan tetap <strong>diteruskan otomatis ke antrean evaluasi manual Evaluator</strong> tanpa menghambat proses peninjauan.
          </div>
        ) : !aiResult ? (
          <p className="text-sm text-ink-secondary">
            Hasil pra-analisis AI belum tersedia atau masih berada dalam antrean pemrosesan asinkron.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-border-default bg-subtle p-3">
                <p className="text-xs text-ink-secondary">Rekomendasi Usulan AI</p>
                <p className="mt-1 text-lg font-bold text-ink">
                  {aiResult.recommended_age_code ?? "-"}
                </p>
              </div>
              <div className="rounded-lg border border-border-default bg-subtle p-3">
                <p className="text-xs text-ink-secondary">Skor Keyakinan Model</p>
                <p className="mt-1 font-mono text-lg font-bold text-ink tabular-nums">
                  {formatConfidencePercent(aiResult.overall_confidence)}
                </p>
              </div>
              <div className="rounded-lg border border-border-default bg-subtle p-3">
                <p className="text-xs text-ink-secondary">Mesin &amp; Versi Model</p>
                <p className="mt-1 font-mono text-xs font-semibold text-ink">
                  {aiResult.ai_provider} / {aiResult.ai_model_version}
                </p>
              </div>
            </div>

            {aiResult.uncertainty_notes ? (
              <p className="rounded-lg border border-border-default bg-subtle/60 px-3.5 py-2.5 text-sm text-ink-secondary">
                <strong className="font-semibold text-ink">Catatan Ketidakpastian AI:</strong>{" "}
                {aiResult.uncertainty_notes}
              </p>
            ) : null}

            {findings.length > 0 ? (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-ink">
                  Temuan Indikator oleh AI ({findings.length})
                </h3>
                <ul className="space-y-2">
                  {findings.map((finding, idx) => (
                    <li
                      key={`${finding.indicator_code}-${idx}`}
                      className="rounded-lg border border-border-default bg-subtle/50 p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-bold text-ink">
                          {finding.indicator_code}
                        </span>
                        <span className="font-mono text-ink-secondary tabular-nums">
                          Keparahan: {severityLabel(finding.severity)} &middot; Keyakinan:{" "}
                          {formatConfidencePercent(finding.confidence_score)}
                        </span>
                      </div>
                      {finding.notes ? (
                        <p className="mt-1 text-sm text-ink-secondary">
                          {finding.notes}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <DecisionHistoryTimeline
            decisions={initialTracker.decision_history}
            showFeedbackNote={false}
          />

          <section className="space-y-3 rounded-xl border border-border-default bg-surface p-4 shadow-xs sm:p-5">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-brand-primary" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-ink">
                Timeline Aktivitas Pengajuan (Audit Log)
              </h2>
            </div>

            {initialTracker.audit_timeline.length === 0 ? (
              <p className="text-xs text-ink-secondary">
                Belum ada catatan aktivitas yang direkam untuk pengajuan ini.
              </p>
            ) : (
              <ol className="space-y-2.5">
                {initialTracker.audit_timeline.map((event) => (
                  <li
                    key={event.id}
                    className="flex flex-col justify-between gap-1 rounded-lg border border-border-default bg-subtle px-3 py-2 text-xs sm:flex-row sm:items-center"
                  >
                    <div className="space-y-0.5">
                      <p className="font-semibold text-ink">{event.label}</p>
                      <p className="font-mono text-xs text-ink-muted">
                        Aktor: {event.actor_type === "system" ? "Sistem / AI Worker" : "Pengguna"}
                      </p>
                    </div>
                    {event.created_at ? (
                      <time
                        dateTime={event.created_at}
                        className="font-mono text-xs text-ink-secondary tabular-nums"
                      >
                        {new Date(event.created_at).toLocaleString("id-ID")}
                      </time>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <div className="space-y-6">
          <section className="space-y-3 rounded-xl border border-border-default bg-surface p-4 shadow-xs sm:p-5">
            <div className="flex items-center gap-2">
              <ImageIcon className="h-4 w-4 text-brand-primary" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-ink">
                Aset Privat Pengajuan ({assets.length})
              </h2>
            </div>

            {assets.length === 0 ? (
              <p className="text-xs text-ink-secondary">
                Tidak ada aset yang terlampir pada pengajuan ini.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {assets.map((asset) => {
                  const isImage = asset.mime_type.startsWith("image/");
                  return (
                    <div
                      key={asset.id}
                      className="space-y-2 rounded-lg border border-border-default bg-subtle p-2.5"
                    >
                      {isImage ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={asset.stream_url}
                          alt={asset.original_filename}
                          className="h-32 w-full rounded-md border border-border-default object-cover"
                        />
                      ) : (
                        <div className="flex h-32 items-center justify-center rounded-md border border-border-default bg-surface text-ink-muted">
                          <FileText className="h-8 w-8" aria-hidden="true" />
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-medium text-ink">
                          {asset.original_filename}
                        </span>
                        <a
                          href={asset.stream_url}
                          target="_blank"
                          rel="noreferrer"
                          className="shrink-0 font-semibold text-brand-primary hover:underline"
                        >
                          Buka
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="space-y-3 rounded-xl border border-border-default bg-surface p-4 shadow-xs sm:p-5">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-brand-primary" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-ink">
                Ringkasan Deklarasi Konten Pengembang
              </h2>
            </div>

            {!submission.content_declaration ? (
              <p className="text-xs text-ink-secondary">
                Deklarasi konten belum diisi pada pengajuan ini.
              </p>
            ) : (
              <div className="space-y-2 text-xs">
                <p className="flex items-center gap-1.5 font-medium text-ink">
                  <ShieldAlert className="h-3.5 w-3.5 text-brand-primary" aria-hidden="true" />
                  <span>
                    Konfirmasi Akurasi:{" "}
                    {submission.content_declaration.confirmed_accurate
                      ? "Terkonfirmasi Akurat"
                      : "Belum Dikonfirmasi"}
                  </span>
                </p>
                {submission.content_declaration.additional_notes ? (
                  <p className="rounded-lg border border-border-default bg-subtle p-2.5 text-ink-secondary">
                    {submission.content_declaration.additional_notes}
                  </p>
                ) : null}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
