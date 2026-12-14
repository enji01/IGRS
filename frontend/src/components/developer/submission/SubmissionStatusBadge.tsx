import {
  getSubmissionStatusMeta,
  type SubmissionStatus,
} from "@/lib/validators/submission";

export function SubmissionStatusBadge({ status }: { status: SubmissionStatus }) {
  const meta = getSubmissionStatusMeta(status);

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
    >
      {meta.label}
    </span>
  );
}
