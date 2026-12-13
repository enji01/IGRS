import { ArrowRight, CheckCircle2, FileCheck2, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";

const AGE_RATINGS = [
  { code: "SU", label: "Semua Umur", tone: "border-state-success/30 bg-state-success-bg text-state-success" },
  { code: "3+", label: "Usia 3+", tone: "border-state-info/30 bg-state-info-bg text-state-info" },
  { code: "7+", label: "Usia 7+", tone: "border-state-info/30 bg-state-info-bg text-state-info" },
  { code: "13+", label: "Usia 13+", tone: "border-state-warning/30 bg-state-warning-bg text-state-warning" },
  { code: "15+", label: "Usia 15+", tone: "border-state-warning/30 bg-state-warning-bg text-state-warning" },
  { code: "18+", label: "Usia 18+", tone: "border-state-danger/30 bg-state-danger-bg text-state-danger" },
];

export default function HomePage() {
  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6 sm:py-14">
      <section className="rounded-2xl border border-border-default bg-surface p-6 shadow-xs sm:p-10">
        <div className="max-w-3xl space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-state-info/30 bg-state-info-bg px-3 py-1 text-xs font-semibold text-state-info">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Simulasi Edukatif Standar IGRS (Permenkominfo No. 2/2024)</span>
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            Integrated Game Rating System (IGRS)
          </h1>

          <p className="text-base leading-relaxed text-ink-secondary sm:text-lg">
            Portal terpadu untuk orkestrasi pengajuan klasifikasi usia game, pra-analisis
            konten berbantuan AI, evaluasi manual evaluator independen, dan publikasi
            keputusan rating resmi secara transparan.
          </p>

          <div className="rounded-lg border border-border-default bg-subtle px-4 py-3 text-sm text-ink-secondary">
            <span className="font-semibold text-ink">Catatan Simulasi:</span>{" "}
            Platform ini merupakan sistem pendukung simulasi akademik dan tidak
            mengeluarkan sertifikasi hukum resmi pemerintah.
          </div>

          <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap">
            <Link
              href="/login"
              className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-2 rounded-lg bg-brand-primary px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              <span>Masuk ke Portal</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/register"
              className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg border border-border-default bg-surface px-5 text-sm font-semibold text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              Daftar Akun Baru
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg border border-border-default bg-subtle px-5 text-sm font-medium text-ink transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              Buka Dashboard Akun
            </Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="igrs-tiers-heading" className="space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2
              id="igrs-tiers-heading"
              className="text-xl font-semibold tracking-tight text-ink"
            >
              Kelompok Klasifikasi Usia IGRS
            </h2>
            <p className="text-sm text-ink-secondary">
              Enam tingkatan klasifikasi usia resmi sebagai acuan evaluasi game digital.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {AGE_RATINGS.map((tier) => (
            <div
              key={tier.code}
              className="flex flex-col justify-between gap-2 rounded-xl border border-border-default bg-surface p-4 shadow-xs"
            >
              <span
                className={`font-mono inline-flex w-fit items-center rounded-md border px-2.5 py-0.5 text-xs font-bold ${tier.tone}`}
              >
                {tier.code}
              </span>
              <span className="text-sm font-medium text-ink">{tier.label}</span>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="igrs-pillars-heading" className="grid gap-4 md:grid-cols-3">
        <h2 id="igrs-pillars-heading" className="sr-only">
          Pilar Utama Platform IGRS
        </h2>

        <article className="space-y-2.5 rounded-xl border border-border-default bg-surface p-5 shadow-xs">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-state-info-bg text-brand-primary">
            <FileCheck2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="text-base font-semibold text-ink">
            Pra-Analisis &amp; Workbench Evaluator
          </h3>
          <p className="text-sm leading-relaxed text-ink-secondary">
            Pengajuan game diproses melalui asesmen konten terstruktur, penyimpanan
            aset privat, dan tinjauan evaluator sebelum dipublikasikan.
          </p>
        </article>

        <article className="space-y-2.5 rounded-xl border border-border-default bg-surface p-5 shadow-xs">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-state-success-bg text-state-success">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="text-base font-semibold text-ink">
            Keamanan Sesi BFF &amp; RBAC
          </h3>
          <p className="text-sm leading-relaxed text-ink-secondary">
            Identitas pengguna diproteksi cookie HttpOnly pada server Next.js dengan
            otorisasi peran Player, Developer, Evaluator, dan Administrator.
          </p>
        </article>

        <article className="space-y-2.5 rounded-xl border border-border-default bg-surface p-5 shadow-xs">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-state-warning-bg text-state-warning">
            <Users className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="text-base font-semibold text-ink">
            Pemisahan Rating Resmi &amp; Komunitas
          </h3>
          <p className="text-sm leading-relaxed text-ink-secondary">
            Klasifikasi usia resmi IGRS dipisahkan secara tegas dari ulasan publik dan
            umpan balik komunitas agar regulasi tetap objektif.
          </p>
        </article>
      </section>
    </div>
  );
}
