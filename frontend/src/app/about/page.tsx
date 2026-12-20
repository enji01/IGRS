import type { Metadata } from "next";
import Link from "next/link";
import { AboutFaqAccordion } from "@/components/public/AboutFaqAccordion";
import { FormAlert } from "@/components/ui/FormAlert";

export const metadata: Metadata = {
  title: "Tentang & FAQ — IGRS Portal",
  description:
    "Pertanyaan umum seputar simulasi akademik Integrated Game Rating System (IGRS), mekanisme AI & Evaluator, dan keterbukaan informasi.",
};

export default function AboutPage() {
  return (
    <div className="mx-auto w-full max-w-4xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          Tentang Portal &amp; FAQ IGRS
        </h1>
        <p className="text-sm leading-relaxed text-ink-secondary">
          Informasi arsitektur layanan, tata kelola klasifikasi usia, serta
          jawaban atas pertanyaan umum terkait simulasi sistem IGRS.
        </p>
      </header>

      <FormAlert
        variant="info"
        title="Penafian Simulasi Akademik (RULE-02)"
        message="Seluruh data klasifikasi dan proses peninjauan di portal ini bersifat simulasi pendidikan berdasarkan Permenkominfo No. 2 Tahun 2024 dan tidak menerbitkan sertifikasi resmi pemerintah."
      />

      <section aria-labelledby="faq-list-heading" className="space-y-4">
        <h2 id="faq-list-heading" className="text-xl font-bold text-ink">
          Pertanyaan yang Sering Diajukan (FAQ)
        </h2>
        <AboutFaqAccordion />
      </section>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border-default bg-surface p-5 shadow-xs">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-ink">
            Siap Menjelajahi Ekosistem IGRS?
          </h2>
          <p className="text-sm text-ink-secondary">
            Buka katalog game terklasifikasi atau baca panduan lengkap 6 kategori usia.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/games"
            className="inline-flex min-h-10 items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover"
          >
            Buka Katalog Game
          </Link>
          <Link
            href="/rating-guide"
            className="inline-flex min-h-10 items-center justify-center rounded-lg border border-border-default bg-surface px-4 text-sm font-semibold text-ink hover:bg-subtle"
          >
            Panduan IGRS
          </Link>
        </div>
      </section>
    </div>
  );
}
