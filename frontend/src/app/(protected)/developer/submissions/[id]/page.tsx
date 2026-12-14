import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SubmissionTrackerShell } from "@/components/developer/submission/SubmissionTrackerShell";
import { FormAlert } from "@/components/ui/FormAlert";
import { fetchDeveloperSubmissionTrackerState } from "@/lib/developer-server";

async function SubmissionTrackerGate({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: submissionId } = await params;
  const result = await fetchDeveloperSubmissionTrackerState(submissionId);

  if (result.status === "unauthenticated") {
    redirect(
      `/login?redirect=${encodeURIComponent(`/developer/submissions/${submissionId}`)}`,
    );
  }

  if (result.status === "invalid") {
    redirect(
      `/api/auth/session-clear?redirect=${encodeURIComponent(`/developer/submissions/${submissionId}`)}&reason=${result.reason}`,
    );
  }

  if (result.status === "forbidden") {
    return (
      <section className="space-y-4 rounded-xl border border-border-default bg-surface p-6 shadow-xs">
        <FormAlert
          variant="danger"
          title="403 — Akses Terbatas"
          message={result.message}
        />
        <Link
          href="/developer/games"
          className="inline-flex min-h-10 items-center text-sm font-semibold text-brand-primary hover:underline"
        >
          Kembali ke Daftar Pengajuan
        </Link>
      </section>
    );
  }

  if (result.status === "not_found") {
    return (
      <section className="space-y-4 rounded-xl border border-border-default bg-surface p-6 shadow-xs">
        <FormAlert
          variant="warning"
          title="Pengajuan Tidak Ditemukan"
          message="Pengajuan game yang diminta tidak ditemukan atau sudah diarsipkan."
        />
        <Link
          href="/developer/games"
          className="inline-flex min-h-10 items-center text-sm font-semibold text-brand-primary hover:underline"
        >
          Kembali ke Daftar Pengajuan
        </Link>
      </section>
    );
  }

  if (result.status === "error") {
    return <FormAlert variant="danger" message={result.message} />;
  }

  return (
    <SubmissionTrackerShell
      initialTracker={result.tracker}
      isVerifiedDeveloper={result.isVerifiedDeveloper}
    />
  );
}

export default function SubmissionTrackerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-brand-primary">
            Developer Studio &middot; Submission Tracker
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Link
            href="/developer"
            className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Studio Hub</span>
          </Link>
          <Link
            href="/developer/games"
            className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-ink"
          >
            <span>Semua Pengajuan</span>
          </Link>
        </div>
      </div>

      <Suspense
        fallback={
          <div className="space-y-4">
            <div className="h-36 animate-pulse rounded-xl border border-border-default bg-surface" />
            <div className="h-48 animate-pulse rounded-xl border border-border-default bg-surface" />
            <div className="h-64 animate-pulse rounded-xl border border-border-default bg-surface" />
          </div>
        }
      >
        <SubmissionTrackerGate params={params} />
      </Suspense>
    </div>
  );
}
