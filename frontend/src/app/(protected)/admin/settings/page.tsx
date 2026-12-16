import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminNavTabs } from "@/components/admin/AdminNavTabs";
import { renderAdminGateBlocked } from "@/components/admin/AdminSessionGateNotice";
import { AdminSettingsPanel } from "@/components/admin/AdminSettingsPanel";
import { fetchAdminSettingsPageState } from "@/lib/admin-server";

export const metadata: Metadata = {
  title: "Pengaturan IGRS — Panel Admin",
  description:
    "Sesuaikan deskripsi kategori klasifikasi usia dan kelola indikator muatan konten IGRS.",
};

async function AdminSettingsContent() {
  const result = await fetchAdminSettingsPageState();

  if (result.status !== "ready") {
    return renderAdminGateBlocked({
      state: result,
      routePath: "/admin/settings",
      errorTitle: "Gagal Memuat Pengaturan IGRS",
    });
  }

  return (
    <div className="space-y-6">
      <AdminNavTabs active="settings" />
      <AdminSettingsPanel initialSettings={result.settings} />
    </div>
  );
}

export default function AdminSettingsPage() {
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
        <AdminSettingsContent />
      </Suspense>
    </div>
  );
}
