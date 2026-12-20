"use client";

import { Building2, Calendar, Gamepad2, Globe, Tag } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { IgrsAgeBadge } from "@/components/ui/IgrsAgeBadge";
import type { PublicGameCard as PublicGameCardData } from "@/lib/validators/public-catalog";

const GAME_MODE_LABELS: Record<string, string> = {
  single_player: "Single-Player",
  multiplayer: "Multiplayer",
  both: "Single & Multiplayer",
};

export function PublicGameCard({ game }: { game: PublicGameCardData }) {
  const [failedCoverUrl, setFailedCoverUrl] = useState<string | null>(null);
  const hasCover = Boolean(game.cover_url) && failedCoverUrl !== game.cover_url;

  const detailHref = `/games/${encodeURIComponent(game.slug)}`;

  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-border-default bg-surface shadow-xs transition-shadow hover:shadow-md">
      <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-border-default bg-subtle">
        {hasCover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={game.cover_url!}
            alt={`Sampul ${game.title}`}
            onError={() => setFailedCoverUrl(game.cover_url ?? null)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-ink-muted">
            <Gamepad2 className="h-8 w-8" aria-hidden="true" />
            <span className="text-xs font-medium">Sampul Belum Tersedia</span>
          </div>
        )}

        {game.official_age_category ? (
          <div className="absolute top-3 left-3">
            <IgrsAgeBadge code={game.official_age_category.code} />
          </div>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col justify-between gap-4 p-5">
        <div className="space-y-2.5">
          <div className="space-y-1">
            <h3 className="line-clamp-2 text-base font-bold text-ink">
              <Link
                href={detailHref}
                className="transition-colors hover:text-brand-primary focus-visible:outline-none focus-visible:underline"
              >
                {game.title}
              </Link>
            </h3>
            {game.studio ? (
              <p className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
                <Building2 className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
                <span className="truncate">
                  {game.studio.studio_name} ({game.studio.country})
                </span>
              </p>
            ) : null}
          </div>

          <p className="line-clamp-3 text-sm leading-relaxed text-ink-secondary">
            {game.description}
          </p>

          <div className="flex flex-wrap gap-1.5">
            {game.genres.slice(0, 3).map((genre) => (
              <span
                key={genre.id}
                className="inline-flex items-center gap-1 rounded-md border border-border-default bg-canvas px-2 py-0.5 text-xs font-medium text-ink-secondary"
              >
                <Tag className="h-3 w-3 text-ink-muted" aria-hidden="true" />
                {genre.name}
              </span>
            ))}
            {game.platforms.slice(0, 3).map((platform) => (
              <span
                key={platform.id}
                className="inline-flex items-center rounded-md bg-subtle px-2 py-0.5 text-xs font-medium text-ink-secondary"
              >
                {platform.name}
              </span>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-default pt-3 text-xs text-ink-muted">
          <div className="flex flex-wrap items-center gap-2">
            <span>{GAME_MODE_LABELS[game.game_mode] ?? game.game_mode}</span>
            <span className="inline-flex items-center gap-1">
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              {game.primary_language}
            </span>
          </div>
          <div className="flex items-center gap-2 tabular-nums">
            {game.published_version ? (
              <span className="rounded bg-subtle px-1.5 py-0.5 font-mono font-semibold text-ink">
                v{game.published_version.version_number}
              </span>
            ) : null}
            {game.release_date ? (
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                {game.release_date}
              </span>
            ) : null}
            <Link
              href={detailHref}
              className="font-semibold text-brand-primary transition-colors hover:text-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              Lihat Detail →
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
