import { ArrowLeft, Building2 } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { WizardStepMetadata } from "@/components/developer/submission/WizardStepMetadata";
import { FormAlert } from "@/components/ui/FormAlert";
import { fetchSubmissionNewPageState } from "@/lib/developer-server";

async function SubmissionNewGate() {
  const result = await fetchSubmissionNewPageState();

  if (result.status === "unauthenticated") {
    redirect("/login?redirect=/developer/games/new");
  }

  if (result.status === "invalid") {
    redirect(
      `/api/auth/session-clear?redirect=${encodeURIComponent("/developer/games/new")}&reason=${result.reason}`,
    );
  }

  if (result.status === "no_profile") {
    return (
      <section className="space-y-4 rounded-xl border border-border-default bg-surface p-6 shadow-xs">
        <div className="flex items-start gap-3">
          <Building2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-primary" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-ink">
              Profil Studio Diperlukan
            </h2>
            <p className="text-sm text-ink-secondary">
              Daftarkan identitas studio Anda terlebih dahulu sebelum membuat
              draft game baru.
            </p>
          </div>
        </div>
        <Link
          href="/developer/register"
          className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover"
        >
          Daftarkan Studio
        </Link>
      </section>
    );
  }

  if (result.status === "archived") {
    return (
      <FormAlert
        variant="warning"
        title="Profil Studio Diarsipkan"
        message={result.message}
      />
    );
  }

  if (result.status === "error") {
    return <FormAlert variant="danger" message={result.message} />;
  }

  return (
    <div className="space-y-4">
      {result.profileStatus !== "verified" ? (
        <FormAlert
          variant="info"
          title="Menyusun Draft Studio"
          message="Profil studio Anda masih dalam tahap verifikasi atau revisi. Anda tetap dapat menyimpan draft awal sekarang dan mengirimkannya setelah studio diverifikasi (RULE-07)."
        />
      ) : null}
      <WizardStepMetadata mode="create" taxonomies={result.taxonomies} />
    </div>
  );
}

export default function NewGameDraftPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Buat Pengajuan Game Baru (Langkah 1/3)
          </h1>
          <p className="text-sm text-ink-secondary">
            Lengkapi metadata permainan dan taksonomi awal untuk disimpan
            sebagai Draft.
          </p>
        </div>

        <Link
          href="/developer/games"
          className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 self-start rounded-lg border border-border-default bg-surface px-3.5 text-sm font-medium text-ink transition-colors hover:bg-subtle"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Daftar Pengajuan</span>
        </Link>
      </div>

      <Suspense
        fallback={
          <div className="h-96 animate-pulse rounded-xl border border-border-default bg-surface" />
        }
      >
        <SubmissionNewGate />
      </Suspense>
    </div>
  );
}
