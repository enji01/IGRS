import { ShieldCheck } from "lucide-react";
import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t border-border-default bg-surface">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-bold text-ink">
            <ShieldCheck className="h-4 w-4 text-brand-primary" aria-hidden="true" />
            <span>Integrated Game Rating System (IGRS)</span>
          </div>
          <p className="text-xs text-ink-muted">
            Simulasi akademik klasifikasi usia game digital berbasis
            Permenkominfo No. 2/2024 (bukan sertifikasi resmi pemerintah).
          </p>
        </div>

        <nav aria-label="Navigasi Footer" className="flex flex-wrap items-center gap-4 text-xs font-semibold text-ink-secondary">
          <Link href="/games" className="hover:text-ink hover:underline">
            Katalog Game
          </Link>
          <Link href="/rating-guide" className="hover:text-ink hover:underline">
            Panduan IGRS
          </Link>
          <Link href="/about" className="hover:text-ink hover:underline">
            Tentang &amp; FAQ
          </Link>
        </nav>
      </div>
    </footer>
  );
}
