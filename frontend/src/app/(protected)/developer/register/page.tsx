import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { DeveloperRegistrationPanel } from "@/components/developer/DeveloperRegistrationPanel";
import { fetchDeveloperRegistrationPageState } from "@/lib/developer-server";

async function DeveloperRegisterGate() {
  const result = await fetchDeveloperRegistrationPageState();

  if (result.status === "unauthenticated") {
    redirect("/login?redirect=/developer/register");
  }

  if (result.status === "invalid") {
    redirect(
      `/api/auth/session-clear?redirect=${encodeURIComponent("/developer/register")}&reason=${result.reason}`,
    );
  }

  const panelKey =
    result.initialState.status === "ready"
      ? `ready-${result.initialState.profile.id}-${result.initialState.profile.verification_status}-${result.initialState.profile.updated_at ?? ""}`
      : result.initialState.status;

  return (
    <DeveloperRegistrationPanel
      key={panelKey}
      initialState={result.initialState}
      defaultContactEmail={result.defaultContactEmail}
    />
  );
}

export default function DeveloperRegisterPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Pendaftaran Studio Developer
          </h1>
          <p className="text-sm text-ink-secondary">
            Lengkapi identitas studio untuk diverifikasi Administrator sebelum
            mengajukan klasifikasi game IGRS.
          </p>
        </div>

        <Link
          href="/dashboard"
          className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 self-start rounded-lg border border-border-default bg-surface px-3.5 text-sm font-medium text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Dashboard</span>
        </Link>
      </div>

      <Suspense
        fallback={
          <div className="space-y-4">
            <div className="h-44 animate-pulse rounded-xl border border-border-default bg-surface" />
            <div className="h-80 animate-pulse rounded-xl border border-border-default bg-surface" />
          </div>
        }
      >
        <DeveloperRegisterGate />
      </Suspense>
    </div>
  );
}
