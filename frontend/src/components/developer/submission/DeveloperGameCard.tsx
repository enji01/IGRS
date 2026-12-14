import { Edit3, Trash2 } from "lucide-react";
import Link from "next/link";
import type { DraftDeleteTarget } from "@/components/developer/submission/DeleteDraftModal";
import { SubmissionStatusBadge } from "@/components/developer/submission/SubmissionStatusBadge";
import type { DeveloperGameSummary } from "@/lib/validators/submission";

export function DeveloperGameCard({
  game,
  onDeleteClick,
}: {
  game: DeveloperGameSummary;
  onDeleteClick: (target: DraftDeleteTarget) => void;
}) {
  const sub = game.latest_submission;
  const isDraft = sub?.status === "draft";

  return (
    <article className="flex flex-col justify-between gap-4 rounded-xl border border-border-default bg-surface p-5 shadow-xs sm:flex-row sm:items-center">
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="truncate text-base font-bold text-ink">{game.title}</h2>
          {sub ? <SubmissionStatusBadge status={sub.status} /> : null}
        </div>
        <p className="line-clamp-2 text-sm text-ink-secondary">
          {game.description}
        </p>
        {sub ? (
          <p className="font-mono text-xs tabular-nums text-ink-muted">
            v{sub.version_number} &middot; Aset: {sub.assets_count}
          </p>
        ) : null}
      </div>

      {sub ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Link
            href={`/developer/submissions/${sub.id}/edit`}
            className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-lg border border-border-default bg-surface px-3.5 text-sm font-semibold text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            <Edit3 className="h-4 w-4" aria-hidden="true" />
            <span>{isDraft ? "Lanjutkan Draft" : "Lihat Pengajuan"}</span>
          </Link>
          {isDraft ? (
            <button
              type="button"
              onClick={() =>
                onDeleteClick({
                  submissionId: sub.id,
                  title: game.title,
                })
              }
              className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-lg border border-state-danger/30 bg-surface px-3.5 text-sm font-medium text-state-danger hover:bg-state-danger-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-state-danger"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Hapus Draft</span>
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
