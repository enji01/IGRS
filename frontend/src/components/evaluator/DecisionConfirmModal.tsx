"use client";

import { ShieldCheck } from "lucide-react";
import { useRef } from "react";
import { useModalDialogA11y } from "@/components/developer/submission/useModalDialogA11y";
import { IgrsAgeBadge } from "@/components/evaluator/IgrsAgeBadge";
import type {
  ClassificationCategoryItem,
  EvaluatorDecisionType,
} from "@/lib/validators/evaluator";

interface DecisionConfirmModalProps {
  isOpen: boolean;
  isSubmitting: boolean;
  gameTitle: string;
  decision: EvaluatorDecisionType;
  selectedCategory: ClassificationCategoryItem | null;
  decisionReason: string;
  onCancel: () => void;
  onConfirm: () => Promise<boolean | void>;
}

function decisionHeading(decision: EvaluatorDecisionType): string {
  switch (decision) {
    case "approved":
      return "Terbitkan Klasifikasi Resmi IGRS";
    case "revision_required":
      return "Kirim Permintaan Revisi ke Developer";
    case "rejected":
      return "Tolak Pengajuan Game";
  }
}

function DecisionConfirmModalDialog({
  isSubmitting,
  gameTitle,
  decision,
  selectedCategory,
  decisionReason,
  onCancel,
  onConfirm,
}: Omit<DecisionConfirmModalProps, "isOpen">) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

  const { suppressReturnFocus } = useModalDialogA11y({
    dialogRef,
    initialFocusRef: cancelBtnRef,
    isBusy: isSubmitting,
    onClose: onCancel,
  });

  async function handleConfirmClick() {
    if (isSubmitting) return;
    const confirmed = await onConfirm();
    if (confirmed === true) {
      suppressReturnFocus();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          onCancel();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="decision-confirm-title"
        className="w-full max-w-lg space-y-4 rounded-2xl border border-border-default bg-surface p-6 shadow-overlay"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-state-info-bg text-brand-primary">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2
              id="decision-confirm-title"
              className="text-lg font-bold text-ink"
            >
              {decisionHeading(decision)}
            </h2>
            <p className="text-xs text-ink-secondary">
              Keputusan dicatat permanen ke riwayat klasifikasi dan log audit sistem.
            </p>
          </div>
        </div>

        <div className="space-y-2 rounded-xl border border-border-default bg-subtle p-4 text-xs">
          <p className="text-ink-secondary">
            Judul Game: <strong className="font-semibold text-ink">{gameTitle}</strong>
          </p>
          {decision === "approved" && selectedCategory ? (
            <div className="flex items-center gap-2">
              <span className="text-ink-secondary">Kategori Usia Resmi:</span>
              <IgrsAgeBadge code={selectedCategory.code} />
            </div>
          ) : null}
          <div>
            <p className="text-ink-secondary">Ringkasan Alasan:</p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-ink">
              {decisionReason}
            </p>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button
            ref={cancelBtnRef}
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg border border-border-default bg-surface px-4 text-sm font-medium text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleConfirmClick}
            className={`inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg px-4 text-sm font-semibold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-50 ${
              decision === "rejected"
                ? "bg-red-700 hover:bg-red-800"
                : "bg-brand-primary hover:bg-brand-hover"
            }`}
          >
            {isSubmitting ? "Menyimpan..." : "Ya, Tetapkan Keputusan"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function DecisionConfirmModal(props: DecisionConfirmModalProps) {
  if (!props.isOpen) {
    return null;
  }

  return (
    <DecisionConfirmModalDialog
      isSubmitting={props.isSubmitting}
      gameTitle={props.gameTitle}
      decision={props.decision}
      selectedCategory={props.selectedCategory}
      decisionReason={props.decisionReason}
      onCancel={props.onCancel}
      onConfirm={props.onConfirm}
    />
  );
}
