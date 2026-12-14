"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

const suppressedModalTokens = new Set<symbol>();

export function useModalDialogA11y({
  dialogRef,
  initialFocusRef,
  isBusy,
  onClose,
}: {
  dialogRef: RefObject<HTMLDivElement | null>;
  initialFocusRef?: RefObject<HTMLElement | null>;
  isBusy: boolean;
  onClose: () => void;
}) {
  const isBusyRef = useRef(isBusy);
  const onCloseRef = useRef(onClose);
  const [modalToken] = useState(() => Symbol("modal-dialog-a11y"));

  useEffect(() => {
    isBusyRef.current = isBusy;
  }, [isBusy]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const suppressReturnFocus = useCallback(() => {
    suppressedModalTokens.add(modalToken);
  }, [modalToken]);

  useEffect(() => {
    suppressedModalTokens.delete(modalToken);
    const previouslyFocused = document.activeElement as HTMLElement | null;
    initialFocusRef?.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isBusyRef.current) {
        onCloseRef.current();
        return;
      }

      if (event.key === "Tab" && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusable.length === 0) return;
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
      if (!suppressedModalTokens.has(modalToken)) {
        previouslyFocused?.focus?.();
      }
      suppressedModalTokens.delete(modalToken);
    };
  }, [dialogRef, initialFocusRef, modalToken]);

  return { suppressReturnFocus };
}
