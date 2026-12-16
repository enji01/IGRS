import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FormAlert } from "@/components/ui/FormAlert";
import type { SessionInvalidReason } from "@/lib/developer-server";

type AdminGateBlockedState =
  | { status: "unauthenticated" }
  | { status: "invalid"; reason: SessionInvalidReason }
  | { status: "forbidden" }
  | { status: "error"; message: string };

export function renderAdminGateBlocked({
  state,
  routePath,
  errorTitle,
}: {
  state: AdminGateBlockedState;
  routePath: string;
  errorTitle: string;
}) {
  if (state.status === "unauthenticated") {
    redirect(`/login?redirect=${encodeURIComponent(routePath)}`);
  }

  if (state.status === "invalid") {
    redirect(
      `/api/auth/session-clear?redirect=${encodeURIComponent(routePath)}&reason=${state.reason}`,
    );
  }

  if (state.status === "forbidden") {
    return (
      <section className="space-y-4 rounded-xl border border-border-default bg-surface p-6 shadow-xs">
        <div className="flex items-center gap-2.5 text-state-danger">
          <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
          <h2 className="text-lg font-semibold">403 — Akses Terbatas</h2>
        </div>
        <FormAlert
          variant="danger"
          message="Akses Khusus Administrator: halaman tata kelola IGRS ini hanya dapat diakses oleh Administrator terotorisasi."
        />
        <div>
          <Link
            href="/dashboard"
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            Kembali ke Dashboard
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-4 rounded-xl border border-border-default bg-surface p-6 shadow-xs">
      <FormAlert
        variant="danger"
        title={errorTitle}
        message={state.message}
      />
      <div>
        <a
          href={routePath}
          className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        >
          Muat Ulang Halaman
        </a>
      </div>
    </section>
  );
}
