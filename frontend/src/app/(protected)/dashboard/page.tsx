import {
  ArrowRight,
  BadgeCheck,
  Building2,
  ClipboardList,
  ShieldAlert,
  UserCog,
} from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LogoutButton } from "@/components/layout/LogoutButton";
import { AvatarBadge } from "@/components/ui/AvatarBadge";
import { FormAlert } from "@/components/ui/FormAlert";
import { RoleBadge } from "@/components/ui/RoleBadge";
import { getCurrentUserSession } from "@/lib/session";

async function DashboardGate() {
  const session = await getCurrentUserSession();

  if (session.status === "unauthenticated") {
    redirect("/login?redirect=/dashboard");
  }

  if (session.status === "invalid") {
    redirect(
      `/api/auth/session-clear?redirect=${encodeURIComponent("/dashboard")}&reason=${session.reason}`,
    );
  }

  if (session.status === "error") {
    return (
      <div className="space-y-4 rounded-2xl border border-border-default bg-surface p-6 shadow-xs">
        <FormAlert
          variant="danger"
          title="Gagal Memuat Sesi Dashboard"
          message="Layanan backend sedang tidak dapat dijangkau atau mengembalikan gangguan sementara. Sesi Anda tetap dipertahankan."
        />
        <div className="flex flex-wrap gap-3">
          <a
            href="/dashboard"
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            Muat Ulang Halaman
          </a>
          <Link
            href="/login"
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg border border-border-default bg-surface px-4 text-sm font-medium text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            Ke Halaman Masuk
          </Link>
        </div>
      </div>
    );
  }

  const { user } = session;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border-default bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <AvatarBadge
              fullName={user.full_name}
              profilePicture={user.profile_picture}
              size="lg"
            />
            <div className="min-w-0 space-y-1.5">
              <p className="text-sm font-medium text-ink-secondary">
                Workspace Akun IGRS
              </p>
              <h1 className="truncate text-2xl font-bold tracking-tight text-ink">
                {user.full_name}
              </h1>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm text-ink-secondary">
                  @{user.username}
                </span>
                {(user.roles ?? []).map((role) => (
                  <RoleBadge key={role.id} role={role} />
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <Link
              href="/profile"
              className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-2 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              <UserCog className="h-4 w-4" aria-hidden="true" />
              <span>Kelola Profil</span>
            </Link>
            <LogoutButton variant="card" />
          </div>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="space-y-3 rounded-xl border border-border-default bg-surface p-5 shadow-xs">
          <h2 className="text-base font-semibold text-ink">
            Status Akun &amp; Verifikasi
          </h2>
          <div className="space-y-2.5 text-sm">
            <div className="flex items-center justify-between gap-2 border-b border-border-default pb-2">
              <span className="text-ink-secondary">Email</span>
              <span className="truncate font-medium text-ink">{user.email}</span>
            </div>
            <div className="flex items-center justify-between gap-2 border-b border-border-default pb-2">
              <span className="text-ink-secondary">Status Akun</span>
              <span
                className={`font-mono rounded-md border px-2 py-0.5 text-xs font-semibold ${
                  user.account_status === "suspended"
                    ? "border-state-danger/30 bg-state-danger-bg text-state-danger"
                    : "border-state-success/30 bg-state-success-bg text-state-success"
                }`}
              >
                {user.account_status}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-secondary">Verifikasi Email</span>
              {user.email_verified_at ? (
                <span className="inline-flex items-center gap-1 font-medium text-state-success">
                  <BadgeCheck className="h-4 w-4" aria-hidden="true" />
                  <span>
                    Terverifikasi (
                    <span className="font-mono tabular-nums">
                      {user.email_verified_at.slice(0, 10)}
                    </span>
                    )
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-medium text-state-warning">
                  <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                  <span>Belum Diverifikasi</span>
                </span>
              )}
            </div>
          </div>
        </section>

        <section className="space-y-3 rounded-xl border border-border-default bg-surface p-5 shadow-xs">
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-brand-primary" aria-hidden="true" />
            <h2 className="text-base font-semibold text-ink">
              Profil Studio Developer
            </h2>
          </div>

          {user.developer_profile ? (
            <div className="space-y-2 text-sm">
              <p className="text-ink">
                Studio:{" "}
                <span className="font-semibold">
                  {user.developer_profile.studio_name}
                </span>
              </p>
              <p className="text-ink-secondary">
                Status verifikasi:{" "}
                <span className="font-mono font-semibold text-ink">
                  {user.developer_profile.verification_status}
                </span>
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm leading-relaxed text-ink-secondary">
                Akun ini belum terhubung dengan profil studio developer. Pendaftaran
                studio untuk pengajuan klasifikasi game akan dibuka pada tahap berikutnya.
              </p>
              <Link
                href="/profile"
                className="inline-flex items-center gap-1.5 rounded-sm text-sm font-semibold text-brand-primary hover:text-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
              >
                <span>Perbarui detail akun</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          )}
        </section>
      </div>

      <section className="rounded-xl border border-dashed border-border-default bg-surface p-6">
        <div className="flex items-start gap-3">
          <ClipboardList
            className="mt-0.5 h-5 w-5 shrink-0 text-ink-muted"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-ink">
              Aktivitas Pengajuan &amp; Evaluasi Game
            </h2>
            <p className="text-sm leading-relaxed text-ink-secondary">
              Belum ada antrean pengajuan atau evaluasi game pada sesi ini. Modul
              pengajuan game, pra-analisis AI, dan workbench evaluator akan tersedia
              pada Epik 2 dan Epik 3.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
      <Suspense
        fallback={
          <div className="space-y-6">
            <div className="h-32 animate-pulse rounded-2xl border border-border-default bg-surface" />
            <div className="grid gap-4 md:grid-cols-2">
              <div className="h-40 animate-pulse rounded-xl border border-border-default bg-surface" />
              <div className="h-40 animate-pulse rounded-xl border border-border-default bg-surface" />
            </div>
          </div>
        }
      >
        <DashboardGate />
      </Suspense>
    </div>
  );
}
