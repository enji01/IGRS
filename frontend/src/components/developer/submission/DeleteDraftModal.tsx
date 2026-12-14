"use client";

import { AlertTriangle, Loader2, X } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { useModalDialogA11y } from "@/components/developer/submission/useModalDialogA11y";
import { FormAlert } from "@/components/ui/FormAlert";
import { parseBffError } from "@/lib/bff-error";

export interface DraftDeleteTarget {
  submissionId: number;
  title: string;
}

interface DeleteDraftModalProps {
  target: DraftDeleteTarget | null;
  onClose: () => void;
  onSuccess: (submissionId: number, message: string) => void;
}

export function DeleteDraftModal({
  target,
  onClose,
  onSuccess,
}: DeleteDraftModalProps) {
  if (!target) {
    return null;
  }

  return (
    <DeleteDraftModalDialog
      target={target}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
}

function DeleteDraftModalDialog({
  target,
  onClose,
  onSuccess,
}: {
  target: DraftDeleteTarget;
  onClose: () => void;
  onSuccess: (submissionId: number, message: string) => void;
}) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSessionExpired, setIsSessionExpired] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

  const { suppressReturnFocus } = useModalDialogA11y({
    dialogRef,
    initialFocusRef: cancelBtnRef,
    isBusy: isDeleting,
    onClose,
  });

  async function handleConfirmDelete() {
    if (isDeleting) return;
    setErrorMessage(null);
    setIsSessionExpired(false);
    setIsDeleting(true);

    try {
      const response = await fetch(
        `/api/developer/submissions/${target.submissionId}`,
        { method: "DELETE" },
      );

      if (!response.ok) {
        if (response.status === 401) {
          setIsSessionExpired(true);
          setErrorMessage("Sesi login Anda berakhir. Silakan masuk kembali.");
          return;
        }
        const parsed = await parseBffError(response);
        setErrorMessage(parsed.message);
        return;
      }

      suppressReturnFocus();
      onSuccess(
        target.submissionId,
        `Draft "${target.title}" berhasil dihapus permanen.`,
      );
    } catch {
      setErrorMessage("Gagal menghubungi server saat menghapus draft.");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isDeleting) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-draft-title"
        className="w-full max-w-md space-y-4 rounded-2xl border border-border-default bg-surface p-6 shadow-overlay"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle
              className="h-5 w-5 shrink-0 text-state-danger"
              aria-hidden="true"
            />
            <h2 id="delete-draft-title" className="text-lg font-bold text-ink">
              Hapus Draft Permanen
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            aria-label="Tutup dialog"
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg text-ink-muted hover:bg-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="text-sm leading-relaxed text-ink-secondary">
          Draft <span className="font-semibold text-ink">{target.title}</span>{" "}
          beserta seluruh aset dan deklarasinya akan dihapus permanen. Aksi ini
          tidak dapat dibatalkan.
        </p>

        {errorMessage ? (
          <div className="space-y-2">
            <FormAlert variant="danger" message={errorMessage} />
            {isSessionExpired ? (
              <Link
                href="/login?redirect=/developer/games"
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
            disabled={isDeleting}
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg border border-border-default bg-surface px-4 text-sm font-medium text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleConfirmDelete}
            disabled={isDeleting}
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-2 rounded-lg bg-state-danger px-4 text-sm font-semibold text-white hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-state-danger disabled:opacity-50"
          >
            {isDeleting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : null}
            <span>Ya, Hapus Permanen</span>
          </button>
        </div>
      </div>
    </div>
  );
}
