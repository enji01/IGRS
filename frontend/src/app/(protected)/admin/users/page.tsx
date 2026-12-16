import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminNavTabs } from "@/components/admin/AdminNavTabs";
import { renderAdminGateBlocked } from "@/components/admin/AdminSessionGateNotice";
import { AdminUsersPanel } from "@/components/admin/AdminUsersPanel";
import { fetchAdminUsersPageState } from "@/lib/admin-server";

export const metadata: Metadata = {
  title: "Manajemen Pengguna — Panel Admin",
  description:
    "Kelola peran RBAC pengguna, status aktif/ditangguhkan, dan pemulihan akun terarsip.",
};

async function AdminUsersContent() {
  const result = await fetchAdminUsersPageState();

  if (result.status !== "ready") {
    return renderAdminGateBlocked({
      state: result,
      routePath: "/admin/users",
      errorTitle: "Gagal Memuat Daftar Pengguna",
    });
  }

  return (
    <div className="space-y-6">
      <AdminNavTabs active="users" />
      <AdminUsersPanel
        initialUsers={result.users}
        currentAdminId={result.currentAdminId}
      />
    </div>
  );
}

export default function AdminUsersPage() {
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
        <AdminUsersContent />
      </Suspense>
    </div>
  );
}
