"use client";

import { Loader2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { FormAlert } from "@/components/ui/FormAlert";
import { parseBffError } from "@/lib/bff-error";
import {
  verifyDeveloperSchema,
  type DeveloperProfile,
} from "@/lib/validators/developer";

interface RejectDeveloperModalProps {
  profile: DeveloperProfile | null;
  onClose: () => void;
  onSubmittingChange?: (isSubmitting: boolean) => void;
  onSuccess: (updatedProfile: DeveloperProfile) => void;
}

export function RejectDeveloperModal({
  profile,
  onClose,
  onSubmittingChange,
  onSuccess,
}: RejectDeveloperModalProps) {
  if (!profile) {
    return null;
  }

  return (
    <RejectDeveloperModalDialog
      profile={profile}
      onClose={onClose}
      onSubmittingChange={onSubmittingChange}
      onSuccess={onSuccess}
    />
  );
}

function RejectDeveloperModalDialog({
  profile,
  onClose,
  onSubmittingChange,
  onSuccess,
}: {
  profile: DeveloperProfile;
  onClose: () => void;
  onSubmittingChange?: (isSubmitting: boolean) => void;
  onSuccess: (updatedProfile: DeveloperProfile) => void;
}) {
  const [reason, setReason] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSessionExpired, setIsSessionExpired] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const isSubmittingRef = useRef(isSubmitting);
  const onCloseRef = useRef(onClose);
  const suppressReturnFocusRef = useRef(false);

  useEffect(() => {
    isSubmittingRef.current = isSubmitting;
  }, [isSubmitting]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    textareaRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isSubmittingRef.current) {
        onCloseRef.current();
        return;
      }

      if (event.key === "Tab" && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not(:disabled), textarea:not(:disabled), [href], input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusable.length === 0) {
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      if (!suppressReturnFocusRef.current) {
        previouslyFocused?.focus?.();
      }
    };
  }, []);

  const trimmedLength = reason.trim().length;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    setErrorMessage(null);
    setIsSessionExpired(false);

    const parsed = verifyDeveloperSchema.safeParse({
      verification_status: "rejected",
      rejection_reason: reason,
    });

    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setErrorMessage(
        flat.rejection_reason?.[0] ??
          "Alasan penolakan minimal 10 karakter (tidak termasuk spasi).",
      );
      return;
    }

    setIsSubmitting(true);
    onSubmittingChange?.(true);
    try {
      const response = await fetch(
        `/api/admin/developers/${profile.id}/verification`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            verification_status: "rejected",
            rejection_reason: reason.trim(),
          }),
        },
      );

      if (!response.ok) {
        if (response.status === 401) {
          setIsSessionExpired(true);
          setErrorMessage(
            "Sesi login Anda telah berakhir. Silakan masuk kembali untuk melanjutkan.",
          );
          onSubmittingChange?.(false);
          return;
        }
        const bffError = await parseBffError(response);
        setErrorMessage(
          bffError.fieldErrors.rejection_reason?.[0] ?? bffError.message,
        );
        onSubmittingChange?.(false);
        return;
      }

      const payload = (await response.json().catch(() => ({}))) as {
        data?: DeveloperProfile;
      };
      suppressReturnFocusRef.current = true;
      onSuccess(
        payload.data ?? {
          ...profile,
          verification_status: "rejected",
          rejection_reason: reason.trim(),
        },
      );
    } catch {
      setErrorMessage(
        "Gagal menghubungi server saat mengirim keputusan penolakan.",
      );
      onSubmittingChange?.(false);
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
        aria-labelledby="reject-developer-modal-title"
        className="w-full max-w-lg rounded-2xl border border-border-default bg-surface p-5 shadow-overlay sm:p-6"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border-default pb-3">
          <div className="min-w-0 space-y-1">
            <h2
              id="reject-developer-modal-title"
              className="text-lg font-semibold text-ink"
            >
              Tolak Verifikasi Studio
            </h2>
            <p className="break-words text-sm text-ink-secondary">
              Studio target:{" "}
              <span className="font-semibold text-ink">
                {profile.studio_name}
              </span>
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Tutup modal penolakan"
            className="inline-flex min-h-11 min-w-11 shrink-0 sm:min-h-10 sm:min-w-10 items-center justify-center rounded-lg border border-border-default bg-surface text-ink-secondary hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
          {errorMessage ? (
            <div id="reject-reason-error">
              <FormAlert variant="danger" message={errorMessage}>
                {isSessionExpired ? (
                  <div>
                    <Link
                      href="/login?redirect=/admin/developers"
                      className="inline-flex min-h-10 items-center rounded-lg bg-brand-primary px-3.5 text-sm font-semibold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                    >
                      Masuk Ulang
                    </Link>
                  </div>
                ) : null}
              </FormAlert>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="reject-reason-input"
                className="block text-sm font-medium text-ink"
              >
                Alasan Penolakan
              </label>
              <span className="font-mono text-xs text-ink-muted tabular-nums">
                {trimmedLength}/1000 (min 10)
              </span>
            </div>
            <textarea
              ref={textareaRef}
              id="reject-reason-input"
              name="rejection_reason"
              rows={4}
              maxLength={1000}
              disabled={isSubmitting}
              aria-invalid={Boolean(errorMessage)}
              aria-describedby={errorMessage ? "reject-reason-error" : undefined}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Jelaskan kekurangan dokumen atau informasi studio minimal 10 karakter agar pengembang dapat memperbaikinya."
              className="w-full rounded-lg border border-border-default bg-surface p-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:bg-subtle"
            />
          </div>

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg border border-border-default bg-surface px-4 text-sm font-medium text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-2 rounded-lg bg-state-danger px-4 text-sm font-semibold text-white transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-state-danger disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              <span>Konfirmasi Penolakan</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
