import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { DeveloperHubPanel } from "@/components/developer/DeveloperHubPanel";
import { fetchDeveloperDashboardPageState } from "@/lib/developer-server";

async function DeveloperHubGate() {
  const result = await fetchDeveloperDashboardPageState();

  if (result.status === "unauthenticated") {
    redirect("/login?redirect=/developer");
  }

  if (result.status === "invalid") {
    redirect(
      `/api/auth/session-clear?redirect=${encodeURIComponent("/developer")}&reason=${result.reason}`,
    );
  }

  return <DeveloperHubPanel initialState={result} />;
}

export default function DeveloperStudioHubPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-brand-primary">
            Developer Studio
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Studio Hub &amp; Progres Pengajuan IGRS
          </h1>
          <p className="text-sm text-ink-secondary">
            Pantau status verifikasi studio, ringkasan KPI pengajuan, hasil pra-analisis AI, dan revisi lintas versi game Anda.
          </p>
        </div>
        <Link
          href="/dashboard"
          className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Kembali ke Dashboard</span>
        </Link>
      </div>

      <Suspense
        fallback={
          <div className="space-y-4">
            <div className="h-32 animate-pulse rounded-xl border border-border-default bg-surface" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-7">
              {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
                <div
                  key={idx}
                  className="h-20 animate-pulse rounded-xl border border-border-default bg-surface"
                />
              ))}
            </div>
            <div className="h-64 animate-pulse rounded-xl border border-border-default bg-surface" />
          </div>
        }
      >
        <DeveloperHubGate />
      </Suspense>
    </div>
  );
}
