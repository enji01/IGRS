"use client";

import { CheckCircle2, Loader2, Save, Send } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import {
  DeclarationIndicatorRow,
  type IndicatorDraftRow,
} from "@/components/developer/submission/DeclarationIndicatorRow";
import { SubmitConfirmationModal } from "@/components/developer/submission/SubmitConfirmationModal";
import { FormAlert } from "@/components/ui/FormAlert";
import { parseBffError } from "@/lib/bff-error";
import {
  upsertContentDeclarationSchema,
  validateCompleteDeclarationForSubmit,
  type ClassificationIndicatorItem,
  type ContentDeclarationItem,
  type SubmissionDetail,
} from "@/lib/validators/submission";

interface WizardStepDeclarationProps {
  submission: SubmissionDetail;
  indicators: ClassificationIndicatorItem[];
  isVerifiedDeveloper: boolean;
  isReadOnly: boolean;
  onDeclarationSaved: (declaration: ContentDeclarationItem) => void;
  onSubmitted: (updated: SubmissionDetail, message: string) => void;
  onLocked: (message: string) => void;
}

function buildRowsFromDeclaration(
  indicators: ClassificationIndicatorItem[],
  declaration?: ContentDeclarationItem | null,
): IndicatorDraftRow[] {
  const existingMap = new Map(
    (declaration?.details ?? []).map((d) => [d.indicator_id, d]),
  );

  return indicators.map((ind) => {
    const saved = existingMap.get(ind.id);
    return {
      indicator_id: ind.id,
      is_present: saved?.is_present ?? false,
      severity: saved?.severity ?? "none",
      developer_notes: saved?.developer_notes ?? "",
    };
  });
}

export function WizardStepDeclaration({
  submission,
  indicators,
  isVerifiedDeveloper,
  isReadOnly,
  onDeclarationSaved,
  onSubmitted,
  onLocked,
}: WizardStepDeclarationProps) {
  const existing = submission.content_declaration;

  const [rows, setRows] = useState<IndicatorDraftRow[]>(() =>
    buildRowsFromDeclaration(indicators, existing),
  );
  const [additionalNotes, setAdditionalNotes] = useState(
    existing?.additional_notes ?? "",
  );
  const [confirmedAccurate, setConfirmedAccurate] = useState(
    existing?.confirmed_accurate ?? false,
  );
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);

  const isDirty = useMemo(() => {
    if (!existing) {
      return confirmedAccurate || additionalNotes.trim() !== "" || rows.some((r) => r.is_present);
    }
    if ((existing.additional_notes ?? "") !== additionalNotes) return true;
    if (Boolean(existing.confirmed_accurate) !== confirmedAccurate) return true;
    const savedRows = buildRowsFromDeclaration(indicators, existing);
    return JSON.stringify(savedRows) !== JSON.stringify(rows);
  }, [existing, additionalNotes, confirmedAccurate, indicators, rows]);

  const hasCover = (submission.assets ?? []).some((a) => a.asset_type === "cover");
  const hasScreenshot = (submission.assets ?? []).some(
    (a) => a.asset_type === "screenshot",
  );
  const activeIndicatorIds = indicators.map((i) => i.id);
  const declarationCheckError = validateCompleteDeclarationForSubmit(
    existing
      ? {
          confirmed_accurate: existing.confirmed_accurate,
          details: existing.details ?? [],
        }
      : null,
    activeIndicatorIds,
  );

  const canSubmit =
    !isReadOnly &&
    !isDirty &&
    isVerifiedDeveloper &&
    hasCover &&
    hasScreenshot &&
    declarationCheckError === null;

  function updateRowByIndicatorId(
    indicatorId: number,
    patch: Partial<IndicatorDraftRow>,
  ) {
    setRows((prev) =>
      prev.map((row) =>
        row.indicator_id === indicatorId ? { ...row, ...patch } : row,
      ),
    );
  }

  async function handleSaveDeclaration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || isReadOnly) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const parsed = upsertContentDeclarationSchema.safeParse({
      additional_notes: additionalNotes,
      confirmed_accurate: confirmedAccurate,
      details: rows,
    });

    if (!parsed.success) {
      const flat = parsed.error.flatten();
      setErrorMsg(
        flat.formErrors[0] ??
          "Periksa kembali pilihan tingkat keparahan indikator konten.",
      );
      return;
    }

    setIsSaving(true);
    try {
      const response = await fetch(
        `/api/developer/submissions/${submission.id}/declaration`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed.data),
        },
      );

      if (!response.ok) {
        const bffErr = await parseBffError(response);
        if (response.status === 409 && bffErr.code === "SUBMISSION_LOCKED") {
          onLocked(bffErr.message);
          return;
        }
        setErrorMsg(bffErr.message);
        return;
      }

      const json = (await response.json()) as { data?: ContentDeclarationItem };
      if (json.data) {
        onDeclarationSaved(json.data);
      }
      setSuccessMsg("Deklarasi konten berhasil disimpan.");
    } catch {
      setErrorMsg("Gagal menyimpan deklarasi konten ke server.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSaveDeclaration}
      className="space-y-5 rounded-xl border border-border-default bg-surface p-5 shadow-xs sm:p-6"
    >
      {!isVerifiedDeveloper && !isReadOnly ? (
        <FormAlert
          variant="warning"
          title="Studio Anda Belum Diverifikasi"
          message="Anda tetap dapat menyimpan deklarasi sebagai Draft. Tombol Submit resmi hanya aktif setelah profil studio disetujui Administrator (RULE-07)."
        />
      ) : null}

      {errorMsg ? <FormAlert variant="danger" message={errorMsg} /> : null}
      {successMsg ? <FormAlert variant="success" message={successMsg} /> : null}

      <div className="space-y-3">
        {indicators.map((ind) => {
          const row = rows.find((r) => r.indicator_id === ind.id);
          if (!row) return null;
          return (
            <DeclarationIndicatorRow
              key={ind.id}
              indicator={ind}
              row={row}
              disabled={isReadOnly || isSaving}
              onTogglePresent={(checked) =>
                updateRowByIndicatorId(ind.id, {
                  is_present: checked,
                  severity: checked ? "mild" : "none",
                })
              }
              onSeverityChange={(severity) =>
                updateRowByIndicatorId(ind.id, { severity })
              }
            />
          );
        })}
      </div>

      <div>
        <label
          htmlFor="decl-additional-notes"
          className="mb-1.5 block text-sm font-semibold text-ink"
        >
          Catatan Tambahan untuk Evaluator (Opsional)
        </label>
        <textarea
          id="decl-additional-notes"
          rows={2}
          value={additionalNotes}
          disabled={isReadOnly || isSaving}
          onChange={(e) => setAdditionalNotes(e.target.value)}
          className="w-full rounded-lg border border-border-default bg-surface p-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:bg-subtle"
        />
      </div>

      <label className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-xl border border-border-default bg-canvas p-3 text-sm text-ink">
        <input
          type="checkbox"
          className="mt-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          checked={confirmedAccurate}
          disabled={isReadOnly || isSaving}
          onChange={(e) => setConfirmedAccurate(e.target.checked)}
        />
        <span>
          Saya menyatakan seluruh deklarasi konten di atas sudah sesuai dengan
          isi permainan yang diajukan.
        </span>
      </label>

      <div className="space-y-1.5 rounded-xl border border-border-default bg-canvas p-4 text-xs text-ink-secondary">
        <p className="font-semibold text-ink">Checklist Kesiapan Submit:</p>
        <p className="flex items-center gap-1.5">
          <CheckCircle2
            className={`h-3.5 w-3.5 ${hasCover && hasScreenshot ? "text-state-success" : "text-ink-muted"}`}
          />
          <span>Minimal 1 Cover &amp; 1 Screenshot diunggah</span>
        </p>
        <p className="flex items-center gap-1.5">
          <CheckCircle2
            className={`h-3.5 w-3.5 ${declarationCheckError === null && !isDirty ? "text-state-success" : "text-ink-muted"}`}
          />
          <span>
            {isDirty
              ? "Simpan perubahan deklarasi terlebih dahulu sebelum mengirim."
              : "Deklarasi konten terkonfirmasi tersimpan"}
          </span>
        </p>
      </div>

      {!isReadOnly ? (
        <div className="flex flex-wrap justify-end gap-3 pt-2">
          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex min-h-11 sm:min-h-10 items-center gap-2 rounded-lg border border-border-default bg-surface px-4 text-sm font-semibold text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-50"
          >
            {isSaving ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Simpan Deklarasi Draft</span>
          </button>

          <button
            type="button"
            disabled={!canSubmit || isSaving}
            onClick={() => setIsSubmitModalOpen(true)}
            className="inline-flex min-h-11 sm:min-h-10 items-center gap-2 rounded-lg bg-brand-primary px-5 text-sm font-semibold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>Submit untuk Klasifikasi IGRS</span>
          </button>
        </div>
      ) : null}

      <SubmitConfirmationModal
        isOpen={isSubmitModalOpen}
        submissionId={submission.id}
        gameTitle={submission.game_version?.game?.title ?? "Game"}
        onClose={() => setIsSubmitModalOpen(false)}
        onLocked={onLocked}
        onSuccess={(updated, message) => {
          setIsSubmitModalOpen(false);
          onSubmitted(updated, message);
        }}
      />
    </form>
  );
}
