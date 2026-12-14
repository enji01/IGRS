import { History, MessageSquareWarning } from "lucide-react";
import { IgrsAgeBadge } from "@/components/evaluator/IgrsAgeBadge";
import type { RatingDecisionItem } from "@/lib/validators/evaluator";

function decisionLabel(decision: RatingDecisionItem["decision"]): {
  label: string;
  badgeClass: string;
} {
  switch (decision) {
    case "approved":
      return {
        label: "Disetujui / Terklasifikasi",
        badgeClass:
          "border-state-success/30 bg-state-success-bg text-state-success",
      };
    case "revision_required":
      return {
        label: "Perlu Revisi Developer",
        badgeClass:
          "border-state-warning/30 bg-state-warning-bg text-state-warning",
      };
    case "rejected":
      return {
        label: "Ditolak",
        badgeClass:
          "border-state-danger/30 bg-state-danger-bg text-state-danger",
      };
  }
}

export function DecisionHistoryTimeline({
  decisions,
  showFeedbackNote = true,
}: {
  decisions: RatingDecisionItem[];
  showFeedbackNote?: boolean;
}) {
  return (
    <div className="space-y-4">
      <section className="space-y-3 rounded-xl border border-border-default bg-surface p-4 shadow-xs sm:p-5">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-brand-primary" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-ink">
            Riwayat Keputusan Resmi (Lintas Versi)
          </h3>
        </div>

        {decisions.length === 0 ? (
          <p className="text-xs text-ink-secondary">
            Belum ada keputusan klasifikasi resmi yang pernah diterbitkan untuk game ini.
          </p>
        ) : (
          <ol className="space-y-3">
            {decisions.map((item) => {
              const meta = decisionLabel(item.decision);
              return (
                <li
                  key={item.id}
                  className="space-y-2 rounded-lg border border-border-default bg-subtle p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-md border px-2 py-0.5 font-semibold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      {item.age_category ? (
                        <IgrsAgeBadge code={item.age_category.code} />
                      ) : null}
                      {item.version_number ? (
                        <span className="font-mono font-semibold text-ink tabular-nums">
                          v{item.version_number}
                        </span>
                      ) : null}
                    </div>
                    {item.decided_at ? (
                      <span className="font-mono text-ink-secondary tabular-nums">
                        {new Date(item.decided_at).toLocaleString("id-ID")}
                      </span>
                    ) : null}
                  </div>

                  <p className="whitespace-pre-wrap text-sm text-ink">
                    {item.decision_reason}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 text-ink-secondary">
                    <span>
                      Evaluator:{" "}
                      <strong className="font-semibold text-ink">
                        {item.decider?.full_name ?? `Evaluator #${item.decided_by}`}
                      </strong>
                    </span>
                    {item.ai_agreed !== null ? (
                      <span>
                        Keselarasan AI:{" "}
                        <strong className="text-ink">
                          {item.ai_agreed
                            ? "Selaras dengan Usulan AI"
                            : "Berbeda dari Usulan AI"}
                        </strong>
                      </span>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {showFeedbackNote ? (
        <section className="space-y-2 rounded-xl border border-border-default bg-surface p-4 shadow-xs sm:p-5">
          <div className="flex items-center gap-2">
            <MessageSquareWarning
              className="h-4 w-4 text-brand-primary"
              aria-hidden="true"
            />
            <h3 className="text-sm font-semibold text-ink">
              Content Feedback Komunitas
            </h3>
          </div>
          <p className="text-xs text-ink-secondary">
            Belum ada laporan Content Feedback komunitas untuk game ini. Laporan pemain setelah game dirilis ke katalog publik akan tampil di bagian ini.
          </p>
        </section>
      ) : null}
    </div>
  );
}
