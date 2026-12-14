"use client";

import { ExternalLink, FileText, Film, Image as ImageIcon, Music } from "lucide-react";
import { useCallback } from "react";
import { formatBytes, type GameAssetItem } from "@/lib/validators/submission";

function assetTypeLabel(assetType: GameAssetItem["asset_type"]): string {
  switch (assetType) {
    case "cover":
      return "Gambar Sampul";
    case "screenshot":
      return "Screenshot";
    case "gameplay_video":
      return "Video Gameplay";
    case "story_video":
      return "Video Cutscene / Cerita";
    case "trailer":
      return "Video Trailer";
    case "document":
      return "Dokumen Pendukung";
    case "audio":
      return "Audio / Dialog";
  }
}

export function WorkbenchMediaGallery({
  assets,
  highlightedAssetId,
}: {
  assets: GameAssetItem[];
  highlightedAssetId: number | null;
}) {
  const scrollHighlightedRef = useCallback(
    (node: HTMLElement | null) => {
      if (node && typeof node.scrollIntoView === "function") {
        node.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    },
    [],
  );

  if (assets.length === 0) {
    return (
      <div className="rounded-xl border border-border-default bg-surface p-6 text-center shadow-xs">
        <p className="text-sm font-semibold text-ink">
          Belum ada aset media terlampir
        </p>
        <p className="mt-1 text-xs text-ink-secondary">
          Pengajuan ini tidak memiliki lampiran aset privat yang tersedia untuk ditinjau.
        </p>
      </div>
    );
  }

  const visualAssets = assets.filter(
    (item) => item.asset_type === "cover" || item.asset_type === "screenshot",
  );
  const videoAssets = assets.filter(
    (item) =>
      item.asset_type === "gameplay_video" ||
      item.asset_type === "story_video" ||
      item.asset_type === "trailer",
  );
  const audioAssets = assets.filter((item) => item.asset_type === "audio");
  const documentAssets = assets.filter((item) => item.asset_type === "document");

  return (
    <div className="space-y-5">
      {visualAssets.length > 0 ? (
        <section className="space-y-3 rounded-xl border border-border-default bg-surface p-4 shadow-xs sm:p-5">
          <div className="flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-brand-primary" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-ink">
              Sampul &amp; Screenshot Privat ({visualAssets.length})
            </h3>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {visualAssets.map((asset) => {
              const isHighlighted = highlightedAssetId === asset.id;
              return (
                <figure
                  key={asset.id}
                  ref={isHighlighted ? scrollHighlightedRef : undefined}
                  className={`overflow-hidden rounded-lg border bg-subtle transition-colors ${
                    isHighlighted
                      ? "border-state-warning ring-2 ring-state-warning/40"
                      : "border-border-default"
                  }`}
                >
                  <div className="aspect-video w-full overflow-hidden bg-slate-200">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/api/assets/${asset.id}`}
                      alt={asset.original_filename}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <figcaption className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-ink-secondary">
                    <span className="truncate font-medium text-ink">
                      {asset.original_filename}
                    </span>
                    <span className="shrink-0 font-mono tabular-nums">
                      #{asset.id} ({assetTypeLabel(asset.asset_type)})
                    </span>
                  </figcaption>
                </figure>
              );
            })}
          </div>
        </section>
      ) : null}

      {videoAssets.length > 0 ? (
        <section className="space-y-3 rounded-xl border border-border-default bg-surface p-4 shadow-xs sm:p-5">
          <div className="flex items-center gap-2">
            <Film className="h-4 w-4 text-brand-primary" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-ink">
              Pemutar Video Gameplay &amp; Trailer Manual ({videoAssets.length})
            </h3>
          </div>
          <p className="text-xs text-ink-secondary">
            AI pada tahap MVP tidak menganalisis video. Gunakan pemutar di bawah untuk meninjau adegan secara manual melalui streaming terotorisasi.
          </p>
          <div className="space-y-4">
            {videoAssets.map((asset) => (
              <div
                key={asset.id}
                className="overflow-hidden rounded-lg border border-border-default bg-subtle p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
                  <span className="font-semibold text-ink">
                    {assetTypeLabel(asset.asset_type)}: {asset.original_filename}
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatBytes(asset.file_size_bytes)}
                  </span>
                </div>
                <video
                  controls
                  preload="metadata"
                  src={`/api/assets/${asset.id}`}
                  className="aspect-video w-full rounded-md bg-slate-900"
                >
                  Browser Anda tidak mendukung pemutar video HTML5.
                </video>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {audioAssets.length > 0 ? (
        <section className="space-y-3 rounded-xl border border-border-default bg-surface p-4 shadow-xs sm:p-5">
          <div className="flex items-center gap-2">
            <Music className="h-4 w-4 text-brand-primary" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-ink">
              Audio &amp; Dialog ({audioAssets.length})
            </h3>
          </div>
          <div className="space-y-3">
            {audioAssets.map((asset) => (
              <div
                key={asset.id}
                className="space-y-2 rounded-lg border border-border-default bg-subtle p-3"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-ink-secondary">
                  <span className="truncate font-medium text-ink">
                    {asset.original_filename}
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatBytes(asset.file_size_bytes)}
                  </span>
                </div>
                <audio
                  controls
                  preload="metadata"
                  src={`/api/assets/${asset.id}`}
                  className="w-full"
                />
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {documentAssets.length > 0 ? (
        <section className="space-y-3 rounded-xl border border-border-default bg-surface p-4 shadow-xs sm:p-5">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-brand-primary" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-ink">
              Dokumen Pendukung ({documentAssets.length})
            </h3>
          </div>
          <ul className="space-y-2">
            {documentAssets.map((asset) => (
              <li
                key={asset.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-border-default bg-subtle px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">
                    {asset.original_filename}
                  </p>
                  <p className="font-mono text-xs text-ink-secondary tabular-nums">
                    PDF • {formatBytes(asset.file_size_bytes)}
                  </p>
                </div>
                <a
                  href={`/api/assets/${asset.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-border-default bg-surface px-3 text-xs font-semibold text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                >
                  <span>Buka Dokumen</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
