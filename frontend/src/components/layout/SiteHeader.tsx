import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { SiteHeaderSession } from "@/components/layout/SiteHeaderSession";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-border-default bg-surface">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex shrink-0 items-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 rounded-lg py-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-primary text-white">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="flex flex-col leading-tight">
              <span className="text-sm font-bold tracking-tight text-ink sm:text-base">
                IGRS Portal
              </span>
              <span className="hidden text-xs text-ink-muted 2xl:inline">
                Simulasi Klasifikasi Usia Game Indonesia
              </span>
            </span>
          </Link>
        </div>

        <Suspense
          fallback={
            <div
              aria-hidden="true"
              className="h-10 w-36 animate-pulse rounded-lg bg-subtle"
            />
          }
        >
          <SiteHeaderSession />
        </Suspense>
      </div>
    </header>
  );
}
