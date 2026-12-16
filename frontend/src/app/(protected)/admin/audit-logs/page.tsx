import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminAuditLogsPanel } from "@/components/admin/AdminAuditLogsPanel";
import { AdminNavTabs } from "@/components/admin/AdminNavTabs";
import { renderAdminGateBlocked } from "@/components/admin/AdminSessionGateNotice";
import { fetchAdminAuditLogsPageState } from "@/lib/admin-server";

export const metadata: Metadata = {
  title: "Log Audit Sistem — Panel Admin",
  description:
    "Penjelajah catatan audit tata kelola yang bersifat append-only (RULE-12).",
};

async function AdminAuditLogsContent() {
  const result = await fetchAdminAuditLogsPageState();

  if (result.status !== "ready") {
    return renderAdminGateBlocked({
      state: result,
      routePath: "/admin/audit-logs",
      errorTitle: "Gagal Memuat Catatan Audit Log",
    });
  }

  return (
    <div className="space-y-6">
      <AdminNavTabs active="audit-logs" />
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          Log Audit Sistem (Immutable)
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-ink-secondary">
          Penjelajah rekaman kejadian keamanan dan tata kelola sistem yang
          bersifat append-only.
        </p>
      </header>
      <AdminAuditLogsPanel initialLogs={result.auditLogs} />
    </div>
  );
}

export default function AdminAuditLogsPage() {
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
        <AdminAuditLogsContent />
      </Suspense>
    </div>
  );
}
