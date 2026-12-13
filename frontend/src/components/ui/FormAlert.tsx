import { AlertCircle, CheckCircle2, Info, AlertTriangle } from "lucide-react";
import type { ReactNode } from "react";

type AlertVariant = "success" | "info" | "warning" | "danger";

interface FormAlertProps {
  variant: AlertVariant;
  title?: string;
  message: string;
  children?: ReactNode;
}

const VARIANT_STYLES: Record<AlertVariant, string> = {
  success: "border-state-success/30 bg-state-success-bg text-ink",
  info: "border-state-info/30 bg-state-info-bg text-ink",
  warning: "border-state-warning/30 bg-state-warning-bg text-ink",
  danger: "border-state-danger/30 bg-state-danger-bg text-ink",
};

function AlertIcon({ variant }: { variant: AlertVariant }) {
  switch (variant) {
    case "success":
      return <CheckCircle2 className="h-5 w-5 shrink-0 text-state-success" aria-hidden="true" />;
    case "info":
      return <Info className="h-5 w-5 shrink-0 text-state-info" aria-hidden="true" />;
    case "warning":
      return <AlertTriangle className="h-5 w-5 shrink-0 text-state-warning" aria-hidden="true" />;
    case "danger":
      return <AlertCircle className="h-5 w-5 shrink-0 text-state-danger" aria-hidden="true" />;
  }
}

export function FormAlert({ variant, title, message, children }: FormAlertProps) {
  return (
    <div
      role="alert"
      aria-live="polite"
      className={`rounded-lg border p-3.5 text-sm ${VARIANT_STYLES[variant]}`}
    >
      <div className="flex items-start gap-2.5">
        <AlertIcon variant={variant} />
        <div className="min-w-0 flex-1 space-y-1.5">
          {title ? <p className="font-semibold text-ink">{title}</p> : null}
          <p className="text-sm leading-relaxed text-ink">{message}</p>
          {children}
        </div>
      </div>
    </div>
  );
}
