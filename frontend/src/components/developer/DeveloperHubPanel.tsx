"use client";

import {
  ArrowRight,
  Bell,
  Building2,
  Edit3,
  Eye,
  GitBranch,
  PlusCircle,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { VerificationStatusBadge } from "@/components/developer/VerificationStatusBadge";
import { SubmissionStatusBadge } from "@/components/developer/submission/SubmissionStatusBadge";
import { IgrsAgeBadge } from "@/components/evaluator/IgrsAgeBadge";
import { FormAlert } from "@/components/ui/FormAlert";
import type { DeveloperHubPageResult } from "@/lib/developer-server";
import { getReleaseStatusMeta } from "@/lib/validators/submission";

type HubPanelInitialState = Extract<
  DeveloperHubPageResult,
  { status: "ready" | "error" }
>;

export function DeveloperHubPanel({
  initialState,
}: {
  initialState: HubPanelInitialState;
}) {
  const router = useRouter();

  if (initialState.status === "error") {
    return (
      <section className="space-y-4 rounded-xl border border-border-default bg-surface p-6 shadow-xs">
        <FormAlert
          variant="danger"
          title="Gagal Memuat Developer Studio Hub"
          message={initialState.message}
        />
        <button
          type="button"
          onClick={() => router.refresh()}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-border-default bg-surface px-4 text-sm font-semibold text-ink hover:bg-subtle"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>Muat Ulang</span>
        </button>
      </section>
    );
  }

  const { dashboard } = initialState;
  const profile = dashboard.studio_profile;
  const isVerified = profile?.verification_status === "verified";

  const kpiCards = [
    { label: "Total Game", value: dashboard.counts.total_games },
    { label: "Draft", value: dashboard.counts.draft_count },
    { label: "Dalam Peninjauan", value: dashboard.counts.in_review_count },
    { label: "Perlu Revisi", value: dashboard.counts.revision_required_count },
    { label: "Disetujui", value: dashboard.counts.approved_count },
    { label: "Ditolak", value: dashboard.counts.rejected_count },
    { label: "Tayang Publik", value: dashboard.counts.released_count },
  ];

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-border-default bg-surface p-5 shadow-xs sm:p-6">
        {dashboard.profile_archived ? (
          <div className="space-y-3">
            <FormAlert
              variant="warning"
              title="Profil Studio Diarsipkan"
              message="Profil studio developer untuk akun ini sedang berstatus terarsip. Hubungi Administrator apabila Anda membutuhkan pemulihan akses studio."
            />
          </div>
        ) : !profile ? (
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-brand-primary" aria-hidden="true" />
                <h2 className="text-base font-bold text-ink">
                  Belum Terdaftar Sebagai Studio Developer
                </h2>
              </div>
              <p className="text-sm text-ink-secondary">
                Daftarkan profil studio Anda dan tunggu verifikasi Administrator sebelum mengajukan game ke sistem IGRS.
              </p>
            </div>
            <Link
              href="/developer/register"
              className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center gap-1.5 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              <span>Daftarkan Studio</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <Building2 className="h-5 w-5 text-brand-primary" aria-hidden="true" />
                <h2 className="text-lg font-bold text-ink">
                  {profile.studio_name}
                </h2>
                <VerificationStatusBadge status={profile.verification_status} />
              </div>
              <p className="text-sm text-ink-secondary">
                {profile.country} &middot; {profile.contact_email}
              </p>
              {profile.verification_status === "rejected" &&
              profile.rejection_reason ? (
                <FormAlert
                  variant="danger"
                  title="Alasan Penolakan Verifikasi"
                  message={profile.rejection_reason}
                />
              ) : null}
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Link
                href="/developer/register"
                className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-lg border border-border-default bg-surface px-3.5 text-sm font-semibold text-ink hover:bg-subtle"
              >
                <span>
                  {profile.verification_status === "rejected"
                    ? "Perbaiki & Ajukan Ulang"
                    : "Kelola Profil Studio"}
                </span>
              </Link>
              {isVerified ? (
                <Link
                  href="/developer/games/new"
                  className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover"
                >
                  <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Ajukan Game Baru</span>
                </Link>
              ) : null}
            </div>
          </div>
        )}
      </section>

      {dashboard.unread_notifications_count > 0 ? (
        <section className="flex flex-col justify-between gap-3 rounded-xl border border-brand-primary/30 bg-subtle px-5 py-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <Bell className="h-4 w-4 shrink-0 text-brand-primary" aria-hidden="true" />
            <p className="text-sm font-medium text-ink tabular-nums">
              Anda memiliki{" "}
              <strong className="font-bold text-brand-primary">
                {dashboard.unread_notifications_count}
              </strong>{" "}
              notifikasi aktivitas yang belum dibaca.
            </p>
          </div>
          <Link
            href="/dashboard#notifikasi"
            className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-brand-primary hover:underline"
          >
            <span>Lihat Notifikasi</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </section>
      ) : null}

      <section aria-label="Ringkasan Status Pengajuan Studio" className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {kpiCards.map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-border-default bg-surface p-4 shadow-xs"
          >
            <p className="text-xs font-medium text-ink-secondary">{card.label}</p>
            <p className="mt-1 text-2xl font-bold text-ink tabular-nums">
              {card.value}
            </p>
          </div>
        ))}
      </section>

      <section className="space-y-4 rounded-xl border border-border-default bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-default pb-3">
          <div>
            <h2 className="text-base font-bold text-ink">
              Pengajuan &amp; Game Terbaru
            </h2>
            <p className="text-xs text-ink-secondary">
              Pantau progres pra-analisis AI, permintaan revisi, serta status tayang publik tiap game.
            </p>
          </div>
          <Link
            href="/developer/games"
            className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-brand-primary hover:underline"
          >
            <span>Kelola Semua Game</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {dashboard.recent_submissions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border-default bg-subtle/40 px-4 py-8 text-center">
            <p className="text-sm text-ink-secondary">
              Belum ada pengajuan game di studio Anda.
            </p>
            {isVerified ? (
              <Link
                href="/developer/games/new"
                className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover"
              >
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                <span>Mulai Pengajuan Game</span>
              </Link>
            ) : null}
          </div>
        ) : (
          <div className="space-y-3">
            {dashboard.recent_submissions.map((game) => {
              const sub = game.latest_submission;
              const isDraft = sub?.status === "draft";
              const releaseMeta = getReleaseStatusMeta(game.release_status);

              return (
                <article
                  key={game.id}
                  className="flex flex-col justify-between gap-4 rounded-xl border border-border-default bg-surface p-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-base font-bold text-ink">
                        {game.title}
                      </h3>
                      {sub ? <SubmissionStatusBadge status={sub.status} /> : null}
                      {game.official_age_category ? (
                        <IgrsAgeBadge code={game.official_age_category.code} />
                      ) : null}
                      {game.official_age_category ? (
                        <span
                          className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${releaseMeta.badgeClass}`}
                        >
                          {releaseMeta.label}
                        </span>
                      ) : null}
                    </div>
                    {sub ? (
                      <p className="font-mono text-xs tabular-nums text-ink-muted">
                        v{sub.version_number} &middot; Percobaan #{sub.attempt_number}{" "}
                        &middot; Aset: {sub.assets_count}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Link
                      href={`/developer/games/${game.id}/versions`}
                      className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-lg border border-border-default bg-surface px-3 text-xs font-semibold text-ink hover:bg-subtle"
                    >
                      <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Kelola Versi</span>
                    </Link>
                    {sub ? (
                      <Link
                        href={
                          isDraft
                            ? `/developer/submissions/${sub.id}/edit`
                            : `/developer/submissions/${sub.id}`
                        }
                        className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-lg bg-brand-primary px-3.5 text-xs font-semibold text-white hover:bg-brand-hover"
                      >
                        {isDraft ? (
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {isDraft ? "Lanjutkan Draft" : "Lacak Pengajuan"}
                        </span>
                      </Link>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
