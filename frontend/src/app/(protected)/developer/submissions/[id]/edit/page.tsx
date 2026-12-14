import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SubmissionWizardShell } from "@/components/developer/submission/SubmissionWizardShell";
import { FormAlert } from "@/components/ui/FormAlert";
import { fetchSubmissionWizardState } from "@/lib/developer-server";

function resolveInitialStep(rawStep?: string): 1 | 2 | 3 {
  if (rawStep === "2") return 2;
  if (rawStep === "3") return 3;
  return 1;
}

async function SubmissionWizardGate({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ step?: string }>;
}) {
  const { id: submissionId } = await params;
  const resolvedSearch = await searchParams;
  const initialStep = resolveInitialStep(resolvedSearch.step);

  const result = await fetchSubmissionWizardState(submissionId);

  if (result.status === "unauthenticated") {
    redirect(
      `/login?redirect=${encodeURIComponent(`/developer/submissions/${submissionId}/edit`)}`,
    );
  }

  if (result.status === "invalid") {
    redirect(
      `/api/auth/session-clear?redirect=${encodeURIComponent(`/developer/submissions/${submissionId}/edit`)}&reason=${result.reason}`,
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
          message="Draft atau pengajuan game yang diminta tidak ditemukan atau sudah dihapus."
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
    <SubmissionWizardShell
      key={`${result.submission.id}-${result.submission.status}`}
      initialSubmission={result.submission}
      taxonomies={result.taxonomies}
      isVerifiedDeveloper={result.isVerifiedDeveloper}
      initialStep={initialStep}
    />
  );
}

export default function EditSubmissionWizardPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ step?: string }>;
}) {
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Wizard Pengajuan Game IGRS
          </h1>
          <p className="text-sm text-ink-secondary">
            Lengkapi metadata, unggah aset media privat, dan konfirmasi
            deklarasi konten sebelum mengirim ke evaluasi.
          </p>
        </div>

        <Link
          href="/developer/games"
          className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center justify-center gap-1.5 self-start whitespace-nowrap rounded-lg border border-border-default bg-surface px-3.5 text-sm font-medium text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Daftar Pengajuan</span>
        </Link>
      </div>

      <Suspense
        fallback={
          <div className="space-y-4">
            <div className="h-20 animate-pulse rounded-xl border border-border-default bg-surface" />
            <div className="h-96 animate-pulse rounded-xl border border-border-default bg-surface" />
          </div>
        }
      >
        <SubmissionWizardGate params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
