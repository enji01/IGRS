import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/LoginForm";
import { sanitizeRedirectPath } from "@/lib/redirect";
import { getCurrentUserSession } from "@/lib/session";

async function LoginGate({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ redirect?: string | string[] }>;
}) {
  const session = await getCurrentUserSession();
  if (session.status === "authenticated") {
    const params = await searchParamsPromise;
    const rawRedirect = Array.isArray(params.redirect)
      ? params.redirect[0]
      : params.redirect;
    redirect(sanitizeRedirectPath(rawRedirect));
  }

  return <LoginForm />;
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string | string[] }>;
}) {
  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-10 sm:py-14">
      <div className="space-y-6 rounded-2xl border border-border-default bg-surface p-6 shadow-xs sm:p-8">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Masuk ke IGRS Portal
          </h1>
          <p className="text-sm text-ink-secondary">
            Gunakan email dan password akun terdaftar Anda untuk mengakses layanan IGRS.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="space-y-4">
              <div className="h-10 animate-pulse rounded-lg bg-subtle" />
              <div className="h-10 animate-pulse rounded-lg bg-subtle" />
              <div className="h-10 animate-pulse rounded-lg bg-subtle" />
            </div>
          }
        >
          <LoginGate searchParamsPromise={searchParams} />
        </Suspense>

        <div className="border-t border-border-default pt-4 text-center text-sm text-ink-secondary">
          Belum punya akun?{" "}
          <Link
            href="/register"
            className="rounded-sm font-semibold text-brand-primary hover:text-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            Daftar sekarang
          </Link>
        </div>
      </div>
    </div>
  );
}
