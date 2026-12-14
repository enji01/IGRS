"use client";

import { Loader2, Send, X } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { useModalDialogA11y } from "@/components/developer/submission/useModalDialogA11y";
import { FormAlert } from "@/components/ui/FormAlert";
import { parseBffError } from "@/lib/bff-error";
import type { SubmissionDetail } from "@/lib/validators/submission";

interface SubmitConfirmationModalProps {
  isOpen: boolean;
  submissionId: number;
  gameTitle: string;
  onClose: () => void;
  onSuccess: (updated: SubmissionDetail, message: string) => void;
  onLocked: (message: string) => void;
}

export function SubmitConfirmationModal(props: SubmitConfirmationModalProps) {
  if (!props.isOpen) {
    return null;
  }

  return <SubmitConfirmationModalDialog {...props} />;
}

function SubmitConfirmationModalDialog({
  submissionId,
  gameTitle,
  onClose,
  onSuccess,
  onLocked,
}: SubmitConfirmationModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSessionExpired, setIsSessionExpired] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

  const { suppressReturnFocus } = useModalDialogA11y({
    dialogRef,
    initialFocusRef: cancelBtnRef,
    isBusy: isSubmitting,
    onClose,
  });

  async function handleConfirmSubmit() {
    if (isSubmitting) return;
    setErrorMsg(null);
    setIsSessionExpired(false);
    setIsSubmitting(true);

    try {
      const response = await fetch(
        `/api/developer/submissions/${submissionId}/submit`,
        { method: "POST" },
      );

      if (!response.ok) {
        if (response.status === 401) {
          setIsSessionExpired(true);
          setErrorMsg("Sesi login Anda telah berakhir. Silakan masuk kembali.");
          return;
        }
        const parsed = await parseBffError(response);
        if (
          response.status === 409 &&
          (parsed.code === "SUBMISSION_LOCKED" ||
            parsed.code === "INVALID_STATUS_TRANSITION")
        ) {
          suppressReturnFocus();
          onClose();
          onLocked(parsed.message);
          return;
        }
        const firstFieldMsg =
          parsed.fieldErrors.assets?.[0] ??
          parsed.fieldErrors.screenshots?.[0] ??
          parsed.fieldErrors.declaration?.[0] ??
          parsed.fieldErrors.genre_ids?.[0] ??
          parsed.fieldErrors.platform_ids?.[0];
        setErrorMsg(firstFieldMsg ?? parsed.message);
        return;
      }

      const json = (await response.json()) as { data?: SubmissionDetail };
      if (!json.data) {
        setErrorMsg("Respons pengajuan tidak valid.");
        return;
      }

      suppressReturnFocus();
      onSuccess(
        json.data,
        `Pengajuan "${gameTitle}" berhasil dikirim ke antrean evaluasi IGRS.`,
      );
    } catch {
      setErrorMsg("Gagal terhubung ke server saat mengirim pengajuan.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="submit-confirm-title"
        className="w-full max-w-md space-y-4 rounded-2xl border border-border-default bg-surface p-6 shadow-overlay"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Send
              className="h-5 w-5 shrink-0 text-brand-primary"
              aria-hidden="true"
            />
            <h2 id="submit-confirm-title" className="text-lg font-bold text-ink">
              Kirim Pengajuan Resmi
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Tutup dialog"
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg text-ink-muted hover:bg-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="text-sm leading-relaxed text-ink-secondary">
          Setelah dikirim,{" "}
          <span className="font-semibold text-ink">{gameTitle}</span> akan
          terkunci dalam mode baca-saja selama proses validasi dan evaluasi
          IGRS berlangsung.
        </p>

        {errorMsg ? (
          <div className="space-y-2">
            <FormAlert variant="danger" message={errorMsg} />
            {isSessionExpired ? (
              <Link
                href={`/login?redirect=${encodeURIComponent(`/developer/submissions/${submissionId}/edit`)}`}
                className="inline-flex min-h-10 items-center text-sm font-semibold text-brand-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
              >
                Masuk kembali
              </Link>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            ref={cancelBtnRef}
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg border border-border-default bg-surface px-4 text-sm font-medium text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleConfirmSubmit}
            disabled={isSubmitting}
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-2 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-50"
          >
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : null}
            <span>Ya, Kirim Pengajuan Resmi</span>
          </button>
        </div>
      </div>
    </div>
  );
}
