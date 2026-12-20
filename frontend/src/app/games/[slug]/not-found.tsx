import { Gamepad2, Search } from "lucide-react";
import Link from "next/link";

export default function PublicGameNotFoundPage() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-16 sm:px-6">
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-border-default bg-surface p-8 text-center shadow-xs">
        <Gamepad2 className="h-10 w-10 text-ink-muted" aria-hidden="true" />
        <div className="space-y-1.5">
          <h1 className="text-xl font-bold text-ink">
            Game Tidak Ditemukan
          </h1>
          <p className="text-sm leading-relaxed text-ink-secondary">
            Game yang Anda cari tidak tersedia di katalog publik atau belum dirilis secara resmi di IGRS.
          </p>
        </div>
        <Link
          href="/games"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:min-h-10"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          Jelajahi Katalog Game
        </Link>
      </div>
    </div>
  );
}
