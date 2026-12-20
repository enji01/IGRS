import { ArrowRight, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { FormAlert } from "@/components/ui/FormAlert";
import { IgrsAgeBadge } from "@/components/ui/IgrsAgeBadge";
import type { PublicRatingGuideData } from "@/lib/validators/public-catalog";

export function RatingGuideView({ guide }: { guide: PublicRatingGuideData }) {
  return (
    <div className="space-y-8">
      <FormAlert
        variant="info"
        title={guide.disclaimer.title}
        message={guide.disclaimer.body}
      />

      <section
        aria-label="Statistik Ekosistem IGRS"
        className="grid gap-4 sm:grid-cols-3"
      >
        <div className="rounded-xl border border-border-default bg-surface p-5 shadow-xs">
          <p className="text-xs font-semibold text-ink-secondary">
            Game Rilis Terklasifikasi
          </p>
          <p className="mt-1 text-3xl font-bold text-ink tabular-nums">
            {guide.stats.released_games_count}
          </p>
        </div>
        <div className="rounded-xl border border-border-default bg-surface p-5 shadow-xs">
          <p className="text-xs font-semibold text-ink-secondary">
            Studio Terverifikasi
          </p>
          <p className="mt-1 text-3xl font-bold text-ink tabular-nums">
            {guide.stats.verified_studios_count}
          </p>
        </div>
        <div className="rounded-xl border border-border-default bg-surface p-5 shadow-xs">
          <p className="text-xs font-semibold text-ink-secondary">
            Tingkatan Resmi IGRS
          </p>
          <p className="mt-1 text-3xl font-bold text-ink tabular-nums">
            {guide.stats.categories_count}
          </p>
        </div>
      </section>

      <section aria-labelledby="guide-categories-heading" className="space-y-4">
        <div className="space-y-1">
          <h2
            id="guide-categories-heading"
            className="text-xl font-bold text-ink"
          >
            6 Kategori Klasifikasi Usia IGRS
          </h2>
          <p className="text-sm text-ink-secondary">
            Pilih salah satu kategori untuk langsung menyaring game rilis pada
            katalog publik.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {guide.categories.map((cat) => {
            const targetParams = new URLSearchParams();
            targetParams.append("age_category[]", cat.code);

            return (
              <article
                key={cat.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-border-default bg-surface p-5 shadow-xs"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <IgrsAgeBadge code={cat.code} size="md" />
                    <span className="text-xs font-semibold text-ink-muted tabular-nums">
                      Usia Min. {cat.min_age} Tahun
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-ink">{cat.name}</h3>
                  <p className="text-sm leading-relaxed text-ink-secondary">
                    {cat.description}
                  </p>
                </div>

                <div>
                  <Link
                    href={`/games?${targetParams.toString()}`}
                    className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-brand-primary hover:underline"
                  >
                    <span>Lihat Game Kategori {cat.code}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="guide-indicators-heading" className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck
              className="h-5 w-5 text-brand-primary"
              aria-hidden="true"
            />
            <h2
              id="guide-indicators-heading"
              className="text-xl font-bold text-ink"
            >
              Indikator Muatan Konten Evaluasi
            </h2>
          </div>
          <p className="text-sm text-ink-secondary">
            Daftar indikator konten aktif yang dideklarasikan developer dan
            diverifikasi evaluator manual.
          </p>
        </div>

        {guide.indicators.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border-default bg-surface p-6 text-sm text-ink-secondary">
            Belum ada indikator muatan konten aktif yang tersedia.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {guide.indicators.map((ind) => (
              <article
                key={ind.id}
                className="space-y-2 rounded-xl border border-border-default bg-surface p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-ink">{ind.name}</h3>
                  {ind.default_min_age_category ? (
                    <IgrsAgeBadge code={ind.default_min_age_category.code} />
                  ) : null}
                </div>
                <p className="font-mono text-xs text-ink-muted">{ind.code}</p>
                <p className="text-sm leading-relaxed text-ink-secondary">
                  {ind.description}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
