import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminNavTabs } from "@/components/admin/AdminNavTabs";
import { AdminReportsPanel } from "@/components/admin/AdminReportsPanel";
import { renderAdminGateBlocked } from "@/components/admin/AdminSessionGateNotice";
import { fetchAdminReportsPageState } from "@/lib/admin-server";

export const metadata: Metadata = {
  title: "Moderasi Laporan Komunitas — Panel Admin",
  description:
    "Tinjau dan moderasi laporan pelanggaran game maupun ulasan komunitas IGRS.",
};

async function AdminReportsContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<Record<string, string | string[] | undefined>>;
}) {
  const rawSearchParams = await searchParamsPromise;
  const result = await fetchAdminReportsPageState(rawSearchParams);

  if (result.status !== "ready") {
    return renderAdminGateBlocked({
      state: result,
      routePath: "/admin/reports",
      errorTitle: "Gagal Memuat Antrean Moderasi Laporan",
    });
  }

  return (
    <div className="space-y-6">
      <AdminNavTabs active="reports" />
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          Moderasi Laporan Komunitas
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-ink-secondary">
          Evaluasi laporan pelanggaran terhadap halaman game atau ulasan komunitas dan tentukan tindakan moderasi dengan tetap mematuhi aturan Conflict of Interest.
        </p>
      </header>
      <AdminReportsPanel
        initialReports={result.reports}
        currentAdminId={result.currentAdminId}
        initialStatus={result.initialStatus}
      />
    </div>
  );
}

export default function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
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
        <AdminReportsContent searchParamsPromise={searchParams} />
      </Suspense>
    </div>
  );
}
