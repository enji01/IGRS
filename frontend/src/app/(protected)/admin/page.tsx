import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminDashboardPanel } from "@/components/admin/AdminDashboardPanel";
import { AdminNavTabs } from "@/components/admin/AdminNavTabs";
import { renderAdminGateBlocked } from "@/components/admin/AdminSessionGateNotice";
import { fetchAdminDashboardPageState } from "@/lib/admin-server";

export const metadata: Metadata = {
  title: "Panel Administrator",
  description:
    "Ringkasan tata kelola platform IGRS, antrean verifikasi studio, pengajuan game, dan log audit.",
};

async function AdminDashboardContent() {
  const result = await fetchAdminDashboardPageState();

  if (result.status !== "ready") {
    return renderAdminGateBlocked({
      state: result,
      routePath: "/admin",
      errorTitle: "Gagal Memuat Ringkasan Admin",
    });
  }

  return (
    <div className="space-y-6">
      <AdminNavTabs active="dashboard" />
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          Dashboard Tata Kelola IGRS
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-ink-secondary">
          Ringkasan pengguna, verifikasi studio developer, progres pengajuan
          klasifikasi game, dan jejak audit sistem terkini.
        </p>
      </header>
      <AdminDashboardPanel
        initialState={{ status: "ready", dashboard: result.dashboard }}
      />
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <Suspense
        fallback={
          <div className="space-y-4">
            <div className="h-12 w-full animate-pulse rounded-xl bg-subtle" />
            <div className="h-44 w-full animate-pulse rounded-xl bg-subtle" />
          </div>
        }
      >
        <AdminDashboardContent />
      </Suspense>
    </div>
  );
}
