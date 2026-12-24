"use client";

import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Flag,
  MessageSquareText,
  RotateCcw,
  Star,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { FormAlert } from "@/components/ui/FormAlert";
import { parseBffError } from "@/lib/bff-error";
import {
  COMMUNITY_REPORT_ACTION_LABELS,
  COMMUNITY_REPORT_REASON_LABELS,
  COMMUNITY_REPORT_STATUS_LABELS,
  CONTENT_FEEDBACK_STATUS_LABELS,
  CONTENT_FEEDBACK_TYPE_LABELS,
  type CommunityReportActionTaken,
  type PlayerActivityData,
  type PlayerActivityTab,
} from "@/lib/validators/community-feedback";

const ACTIVITY_TABS: Array<{ key: PlayerActivityTab; label: string }> = [
  { key: "overview", label: "Ringkasan" },
  { key: "ratings", label: "Rating & Ulasan" },
  { key: "feedbacks", label: "Masukan Konten" },
  { key: "reports", label: "Laporan Komunitas" },
];

function formatDateId(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function PlayerActivityPanel({
  initialActivity,
  initialError = null,
}: {
  initialActivity: PlayerActivityData | null;
  initialError?: string | null;
}) {
  const [activity, setActivity] = useState<PlayerActivityData | null>(
    initialActivity,
  );
  const [activeTab, setActiveTab] = useState<PlayerActivityTab>(
    initialActivity?.tab ?? "overview",
  );
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);

  async function loadTab(tab: PlayerActivityTab, page = 1) {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetch(
        `/api/player/activity?tab=${encodeURIComponent(tab)}&page=${page}&per_page=10`,
      );
      if (!res.ok) {
        const err = await parseBffError(res);
        setErrorMessage(err.message);
        return;
      }
      const json = (await res.json()) as { data?: PlayerActivityData };
      if (json.data) {
        setActivity(json.data);
        setActiveTab(tab);
      }
    } catch {
      setErrorMessage("Gagal memuat riwayat aktivitas komunitas.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section
      aria-labelledby="player-activity-heading"
      className="min-w-0 space-y-5 rounded-xl border border-border-default bg-surface p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2
            id="player-activity-heading"
            className="flex items-center gap-2 text-base font-bold text-ink sm:text-lg"
          >
            <Activity className="h-5 w-5 shrink-0 text-brand-primary" aria-hidden="true" />
            <span>Aktivitas Komunitas &amp; Rating Saya</span>
          </h2>
          <p className="text-sm text-ink-secondary">
            Pantau riwayat penilaian 5 aspek, masukan ketidaksesuaian konten IGRS, dan status laporan komunitas Anda.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadTab(activeTab, activity?.meta?.current_page ?? 1)}
          disabled={loading}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border-default bg-canvas px-3 text-xs font-semibold text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-60 sm:min-h-10"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Muat Ulang</span>
        </button>
      </div>

      {activity ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-border-default bg-canvas p-3.5">
            <p className="text-xs font-medium text-ink-muted">Total Rating &amp; Ulasan</p>
            <p className="mt-1 text-xl font-bold text-ink tabular-nums">
              {activity.summary.ratings_count}
            </p>
          </div>
          <div className="rounded-lg border border-border-default bg-canvas p-3.5">
            <p className="text-xs font-medium text-ink-muted">Masukan Konten IGRS</p>
            <p className="mt-1 text-xl font-bold text-ink tabular-nums">
              {activity.summary.feedbacks_count}
            </p>
          </div>
          <div className="rounded-lg border border-border-default bg-canvas p-3.5">
            <p className="text-xs font-medium text-ink-muted">Laporan Komunitas</p>
            <p className="mt-1 text-xl font-bold text-ink tabular-nums">
              {activity.summary.reports_count}
            </p>
          </div>
        </div>
      ) : null}

      <div
        role="tablist"
        aria-label="Filter aktivitas komunitas"
        className="flex flex-wrap gap-2"
      >
        {ACTIVITY_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.key}
            onClick={() => void loadTab(tab.key, 1)}
            className={`inline-flex min-h-11 items-center rounded-lg border px-3.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10 ${
              activeTab === tab.key
                ? "border-brand-primary bg-brand-primary text-white"
                : "border-border-default bg-canvas text-ink-secondary hover:bg-subtle hover:text-ink"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {errorMessage ? (
        <FormAlert variant="danger" message={errorMessage} />
      ) : null}

      {loading ? (
        <div className="space-y-3" aria-busy="true">
          <div className="h-20 animate-pulse rounded-xl bg-subtle" />
          <div className="h-20 animate-pulse rounded-xl bg-subtle" />
        </div>
      ) : !activity ? (
        <div className="rounded-xl border border-dashed border-border-default bg-canvas p-5 text-center text-sm text-ink-muted">
          Data aktivitas komunitas belum tersedia saat ini.
        </div>
      ) : (
        <div className="space-y-5">
          {(activeTab === "overview" || activeTab === "ratings") && (
            <div className="space-y-2.5">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-muted">
                <Star className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Rating &amp; Ulasan Terbaru</span>
              </h3>
              {activity.ratings.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border-default px-4 py-3 text-xs text-ink-muted">
                  Anda belum mengirimkan rating atau ulasan komunitas.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {activity.ratings.map((item) => (
                    <li
                      key={item.id}
                      className="min-w-0 space-y-1.5 rounded-xl border border-border-default bg-canvas p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {item.game?.slug ? (
                          <Link
                            href={`/games/${encodeURIComponent(item.game.slug)}`}
                            className="break-words text-sm font-bold text-brand-primary hover:underline"
                          >
                            {item.game.title}
                          </Link>
                        ) : (
                          <span className="text-sm font-bold text-ink">
                            {item.game?.title ?? "Game IGRS"}
                          </span>
                        )}
                        <span className="rounded-md border border-border-default bg-surface px-2 py-0.5 text-xs font-bold text-ink tabular-nums">
                          {item.overall_rating.toFixed(1)} / 5.0
                        </span>
                      </div>
                      {item.review_title ? (
                        <p className="break-words text-sm font-semibold text-ink">
                          {item.review_title}
                        </p>
                      ) : null}
                      {item.review_body ? (
                        <p className="break-words text-xs leading-relaxed text-ink-secondary">
                          {item.review_body}
                        </p>
                      ) : null}
                      <p className="text-xs text-ink-muted tabular-nums">
                        Diperbarui {formatDateId(item.updated_at)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {(activeTab === "overview" || activeTab === "feedbacks") && (
            <div className="space-y-2.5">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-muted">
                <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Masukan Konten IGRS</span>
              </h3>
              {activity.feedbacks.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border-default px-4 py-3 text-xs text-ink-muted">
                  Belum ada masukan konten yang Anda kirimkan.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {activity.feedbacks.map((fb) => (
                    <li
                      key={fb.id}
                      className="min-w-0 space-y-2 rounded-xl border border-border-default bg-canvas p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="break-words text-sm font-bold text-ink">
                          {fb.game?.title ?? "Game IGRS"} •{" "}
                          {CONTENT_FEEDBACK_TYPE_LABELS[fb.feedback_type]}
                        </span>
                        <span className="rounded-full border border-border-default bg-surface px-2.5 py-0.5 text-xs font-semibold text-ink">
                          {CONTENT_FEEDBACK_STATUS_LABELS[fb.status]}
                        </span>
                      </div>
                      <p className="break-words text-xs leading-relaxed text-ink-secondary">
                        {fb.description}
                      </p>
                      {fb.resolution_notes ? (
                        <p className="break-words rounded-lg bg-subtle px-3 py-2 text-xs text-ink">
                          <span className="font-semibold">Tanggapan Evaluator:</span>{" "}
                          {fb.resolution_notes}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {(activeTab === "overview" || activeTab === "reports") && (
            <div className="space-y-2.5">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-muted">
                <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Laporan Komunitas</span>
              </h3>
              {activity.reports.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border-default px-4 py-3 text-xs text-ink-muted">
                  Belum ada laporan komunitas yang Anda ajukan.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {activity.reports.map((rep) => (
                    <li
                      key={rep.id}
                      className="min-w-0 space-y-2 rounded-xl border border-border-default bg-canvas p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="break-words text-sm font-bold text-ink">
                          {rep.game?.title ?? "Game IGRS"} •{" "}
                          {COMMUNITY_REPORT_REASON_LABELS[rep.reason_category]}
                        </span>
                        <span className="rounded-full border border-border-default bg-surface px-2.5 py-0.5 text-xs font-semibold text-ink">
                          {COMMUNITY_REPORT_STATUS_LABELS[rep.status]}
                        </span>
                      </div>
                      <p className="break-words text-xs leading-relaxed text-ink-secondary">
                        {rep.description}
                      </p>
                      {rep.target_type === "community_rating" &&
                      !rep.reported_rating ? (
                        <p className="rounded-lg border border-border-default bg-subtle px-3 py-2 text-xs italic text-ink-secondary">
                          Ulasan disembunyikan oleh moderator.
                        </p>
                      ) : null}
                      {rep.action_taken ? (
                        <p className="text-xs font-medium text-ink">
                          Tindakan:{" "}
                          {COMMUNITY_REPORT_ACTION_LABELS[
                            rep.action_taken as CommunityReportActionTaken
                          ] ?? rep.action_taken}
                        </p>
                      ) : null}
                      {rep.resolution_notes ? (
                        <p className="break-words rounded-lg bg-subtle px-3 py-2 text-xs text-ink">
                          <span className="font-semibold">Catatan Moderator:</span>{" "}
                          {rep.resolution_notes}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {activity.meta && activity.meta.last_page > 1 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-default pt-3">
              <button
                type="button"
                disabled={activity.meta.current_page <= 1 || loading}
                onClick={() =>
                  void loadTab(activeTab, (activity.meta?.current_page ?? 2) - 1)
                }
                className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-border-default bg-canvas px-3 text-xs font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-50 sm:min-h-10"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span>Sebelumnya</span>
              </button>
              <span className="text-xs font-medium text-ink-secondary tabular-nums">
                Halaman {activity.meta.current_page} dari {activity.meta.last_page}
              </span>
              <button
                type="button"
                disabled={
                  activity.meta.current_page >= activity.meta.last_page || loading
                }
                onClick={() =>
                  void loadTab(activeTab, (activity.meta?.current_page ?? 1) + 1)
                }
                className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-border-default bg-canvas px-3 text-xs font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-50 sm:min-h-10"
              >
                <span>Berikutnya</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
