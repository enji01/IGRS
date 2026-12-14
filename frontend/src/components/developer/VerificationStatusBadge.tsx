import { BadgeCheck, Clock, XCircle } from "lucide-react";
import type { DeveloperVerificationStatus } from "@/lib/validators/developer";

const STATUS_CONFIG: Record<
  DeveloperVerificationStatus,
  {
    label: string;
    className: string;
  }
> = {
  pending: {
    label: "Menunggu Verifikasi",
    className:
      "border-state-warning/30 bg-state-warning-bg text-state-warning",
  },
  verified: {
    label: "Terverifikasi",
    className:
      "border-state-success/30 bg-state-success-bg text-state-success",
  },
  rejected: {
    label: "Ditolak",
    className: "border-state-danger/30 bg-state-danger-bg text-state-danger",
  },
};

function StatusIcon({ status }: { status: DeveloperVerificationStatus }) {
  switch (status) {
    case "pending":
      return <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    case "verified":
      return <BadgeCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    case "rejected":
      return <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
  }
}

export function VerificationStatusBadge({
  status,
}: {
  status: DeveloperVerificationStatus;
}) {
  const config = STATUS_CONFIG[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-semibold ${config.className}`}
    >
      <StatusIcon status={status} />
      <span>{config.label}</span>
    </span>
  );
}
