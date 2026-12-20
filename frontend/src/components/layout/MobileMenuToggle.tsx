"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { LogoutButton } from "@/components/layout/LogoutButton";

interface MobileMenuToggleProps {
  isAuthenticated: boolean;
  userName?: string;
  isAdmin?: boolean;
  isEvaluator?: boolean;
  hasStudioProfile?: boolean;
}

export function MobileMenuToggle({
  isAuthenticated,
  userName,
  isAdmin = false,
  isEvaluator = false,
  hasStudioProfile = false,
}: MobileMenuToggleProps) {
  const pathname = usePathname();
  const [openedPath, setOpenedPath] = useState<string | null>(null);
  const isOpen = openedPath === pathname;

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpenedPath(null);
      }
    }

    function handleHeaderPanelOpen(event: Event) {
      const custom = event as CustomEvent<string>;
      if (custom.detail !== "mobile-menu") {
        setOpenedPath(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("igrs:header-panel-open", handleHeaderPanelOpen);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("igrs:header-panel-open", handleHeaderPanelOpen);
    };
  }, [isOpen]);

  return (
    <div className="xl:hidden">
      <button
        type="button"
        onClick={() => {
          const next = isOpen ? null : pathname;
          if (next) {
            window.dispatchEvent(
              new CustomEvent("igrs:header-panel-open", {
                detail: "mobile-menu",
              }),
            );
          }
          setOpenedPath(next);
        }}
        aria-expanded={isOpen}
        aria-label={isOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-border-default bg-surface text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
      >
        {isOpen ? (
          <X className="h-5 w-5" aria-hidden="true" />
        ) : (
          <Menu className="h-5 w-5" aria-hidden="true" />
        )}
      </button>

      {isOpen ? (
        <div
          role="dialog"
          aria-label="Menu navigasi seluler"
          className="fixed inset-x-0 top-16 z-40 border-b border-border-default bg-surface p-4 shadow-overlay"
        >
          <div className="flex flex-col gap-2">
            <Link
              href="/games"
              onClick={() => setOpenedPath(null)}
              className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              Katalog Game
            </Link>
            <Link
              href="/rating-guide"
              onClick={() => setOpenedPath(null)}
              className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              Panduan IGRS
            </Link>
            <Link
              href="/about"
              onClick={() => setOpenedPath(null)}
              className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              Tentang &amp; FAQ
            </Link>
            <hr className="border-border-default" />
            {isAuthenticated ? (
              <>
                {userName ? (
                  <p className="px-2 py-1 text-xs font-medium text-ink-muted">
                    Masuk sebagai <span className="font-semibold text-ink">{userName}</span>
                  </p>
                ) : null}
                <Link
                  href="/dashboard"
                  onClick={() => setOpenedPath(null)}
                  className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                >
                  Dashboard Akun
                </Link>
                <Link
                  href={hasStudioProfile ? "/developer" : "/developer/register"}
                  onClick={() => setOpenedPath(null)}
                  className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                >
                  {hasStudioProfile ? "Studio Hub" : "Studio Developer"}
                </Link>
                {hasStudioProfile ? (
                  <Link
                    href="/developer/games"
                    onClick={() => setOpenedPath(null)}
                    className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                  >
                    Pengajuan Game
                  </Link>
                ) : null}
                {isEvaluator ? (
                  <Link
                    href="/evaluator/queue"
                    onClick={() => setOpenedPath(null)}
                    className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                  >
                    Antrean Evaluasi
                  </Link>
                ) : null}
                {isAdmin ? (
                  <Link
                    href="/admin"
                    onClick={() => setOpenedPath(null)}
                    className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                  >
                    Panel Admin
                  </Link>
                ) : null}
                <Link
                  href="/profile"
                  onClick={() => setOpenedPath(null)}
                  className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                >
                  Pengaturan Profil
                </Link>
                <div className="pt-1">
                  <LogoutButton variant="card" />
                </div>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  onClick={() => setOpenedPath(null)}
                  className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border-default bg-surface px-4 text-sm font-medium text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                >
                  Masuk
                </Link>
                <Link
                  href="/register"
                  onClick={() => setOpenedPath(null)}
                  className="inline-flex min-h-11 items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                >
                  Daftar Akun
                </Link>
              </>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
