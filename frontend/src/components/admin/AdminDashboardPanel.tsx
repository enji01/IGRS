"use client";

import {
  ArrowRight,
  Building2,
  ClipboardCheck,
  FileSearch,
  RefreshCw,
  Settings,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormAlert } from "@/components/ui/FormAlert";
import type { AdminDashboardData } from "@/lib/validators/admin-governance";

type AdminDashboardPanelState =
  | { status: "ready"; dashboard: AdminDashboardData }
  | { status: "error"; message: string };

export function AdminDashboardPanel({
  initialState,
}: {
  initialState: AdminDashboardPanelState;
}) {
  const router = useRouter();

  if (initialState.status === "error") {
    return (
      <section className="space-y-4 rounded-xl border border-border-default bg-surface p-6 shadow-xs">
        <FormAlert
          variant="danger"
          title="Gagal Memuat Dashboard Administrator"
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

  const kpis = [
    {
      label: "Total Pengguna",
      value: dashboard.user_counts.total,
      sub: `${dashboard.user_counts.active} aktif · ${dashboard.user_counts.suspended} ditangguhkan · ${dashboard.user_counts.archived} diarsipkan`,
    },
    {
      label: "Studio Menunggu Verifikasi",
      value: dashboard.developer_counts.pending,
      sub: `${dashboard.developer_counts.verified} terverifikasi · ${dashboard.developer_counts.rejected} ditolak`,
    },
    {
      label: "Total Game & Rilis",
      value: dashboard.submission_counts.total_games,
      sub: `${dashboard.submission_counts.released_games} tayang publik · ${dashboard.submission_counts.in_review} dalam antrean`,
    },
    {
      label: "Indikator IGRS Aktif",
      value: dashboard.settings_counts.active_indicators_count,
      sub: `${dashboard.settings_counts.categories_count} kategori IGRS · ${dashboard.settings_counts.total_indicators_count} total indikator`,
    },
  ];

  const shortcuts = [
    {
      title: "Antrean Verifikasi Studio",
      description: `${dashboard.developer_counts.pending} pengajuan studio developer menunggu peninjauan.`,
      href: "/admin/developers",
      icon: Building2,
    },
    {
      title: "Pengguna, Multi-Role & Soft Delete",
      description: "Kelola role akun, suspend pelanggaran, dan arsip/pemulihan akun pengguna.",
      href: "/admin/users",
      icon: Users,
    },
    {
      title: "Pengaturan Kategori & Indikator IGRS",
      description: "Sesuaikan deskripsi 6 kategori IGRS (RULE-02) dan indikator konten deklarasi.",
      href: "/admin/settings",
      icon: Settings,
    },
    {
      title: "Immutable Audit Logs",
      description: "Telusuri catatan aktivitas sistem dan mutasi kritis secara append-only (RULE-12).",
      href: "/admin/audit-logs",
      icon: FileSearch,
    },
  ];

  return (
    <div className="space-y-6">
      <section
        aria-label="Ringkasan KPI Tata Kelola Admin"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        {kpis.map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-border-default bg-surface p-5 shadow-xs"
          >
            <p className="text-xs font-semibold text-ink-secondary">
              {item.label}
            </p>
            <p className="mt-1.5 text-3xl font-bold text-ink tabular-nums">
              {item.value}
            </p>
            <p className="mt-1.5 text-xs text-ink-muted tabular-nums">
              {item.sub}
            </p>
          </div>
        ))}
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        {shortcuts.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.href}
              href={card.href}
              className="group flex flex-col justify-between gap-3 rounded-xl border border-border-default bg-surface p-5 shadow-xs transition-colors hover:border-brand-primary/40 hover:bg-subtle/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-brand-primary">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  <h2 className="text-base font-bold text-ink group-hover:text-brand-primary">
                    {card.title}
                  </h2>
                </div>
                <p className="text-sm text-ink-secondary">{card.description}</p>
              </div>
              <span className="inline-flex items-center gap-1 text-sm font-semibold text-brand-primary">
                <span>Buka Modul</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </span>
            </Link>
          );
        })}
      </section>

      <section className="space-y-4 rounded-xl border border-border-default bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-default pb-3">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-brand-primary" aria-hidden="true" />
            <h2 className="text-base font-bold text-ink">
              Aktivitas Audit Terbaru
            </h2>
          </div>
          <Link
            href="/admin/audit-logs"
            className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-brand-primary hover:underline"
          >
            <span>Lihat Semua Audit Log</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {dashboard.recent_audit_logs.length === 0 ? (
          <p className="text-sm text-ink-secondary">
            Belum ada peristiwa audit yang tercatat.
          </p>
        ) : (
          <ol className="space-y-2.5">
            {dashboard.recent_audit_logs.map((log) => (
              <li
                key={log.id}
                className="flex flex-col justify-between gap-2 rounded-lg border border-border-default bg-subtle px-3.5 py-2.5 text-xs sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="font-mono font-bold text-ink break-all">
                    {log.action}
                  </p>
                  <p className="text-ink-secondary">
                    Aktor:{" "}
                    <span className="font-semibold text-ink">
                      {log.actor?.full_name ?? log.actor_email ?? log.actor_type}
                    </span>{" "}
                    &middot; Target:{" "}
                    <span className="font-mono">
                      {log.auditable_type}#{log.auditable_id}
                    </span>
                  </p>
                </div>
                {log.created_at ? (
                  <time
                    dateTime={log.created_at}
                    className="shrink-0 font-mono text-ink-muted tabular-nums"
                  >
                    {new Date(log.created_at).toLocaleString("id-ID")}
                  </time>
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
