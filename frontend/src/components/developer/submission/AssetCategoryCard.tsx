import { FileText, Loader2, Trash2, Upload } from "lucide-react";
import type { ChangeEvent } from "react";
import {
  ASSET_RULES,
  formatBytes,
  type AssetType,
  type GameAssetItem,
} from "@/lib/validators/submission";

export function AssetCategoryCard({
  assetType,
  groupAssets,
  isReadOnly,
  isBusy,
  isUploadingThisType,
  deletingAssetId,
  onFileSelect,
  onDeleteAsset,
}: {
  assetType: AssetType;
  groupAssets: GameAssetItem[];
  isReadOnly: boolean;
  isBusy: boolean;
  isUploadingThisType: boolean;
  deletingAssetId: number | null;
  onFileSelect: (type: AssetType, event: ChangeEvent<HTMLInputElement>) => void;
  onDeleteAsset: (assetId: number) => void;
}) {
  const rule = ASSET_RULES[assetType];
  const isFull = groupAssets.length >= rule.maxCount;

  return (
    <section className="space-y-3 rounded-xl border border-border-default bg-canvas p-4">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div>
          <h3 className="text-sm font-bold text-ink">
            {rule.label}
            {assetType === "cover" || assetType === "screenshot" ? " *" : ""}
          </h3>
          <p className="text-xs text-ink-secondary">{rule.hint}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs font-semibold tabular-nums text-ink-secondary">
            {groupAssets.length} / {rule.maxCount}
          </span>
          {!isReadOnly ? (
            <label
              className={`inline-flex min-h-11 sm:min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-border-default bg-surface px-3 text-xs font-semibold text-ink hover:bg-subtle focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-primary ${
                isFull || isBusy ? "pointer-events-none opacity-50" : ""
              }`}
            >
              {isUploadingThisType ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{isUploadingThisType ? "Mengunggah..." : "Unggah"}</span>
              <input
                type="file"
                accept={rule.accept}
                data-testid={`asset-input-${assetType}`}
                disabled={isFull || isBusy}
                onChange={(e) => onFileSelect(assetType, e)}
                className="sr-only"
              />
            </label>
          ) : null}
        </div>
      </div>

      {groupAssets.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {groupAssets.map((asset) => {
            const proxyUrl = `/api/assets/${asset.id}`;
            const isImage = asset.mime_type.startsWith("image/");
            const isVideo = asset.mime_type.startsWith("video/");
            const isAudio = asset.mime_type.startsWith("audio/");

            return (
              <div
                key={asset.id}
                className="flex flex-col justify-between gap-2 rounded-lg border border-border-default bg-surface p-3"
              >
                {isImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={proxyUrl}
                    alt={asset.original_filename}
                    className="max-h-48 w-auto max-w-full rounded-md bg-subtle object-contain"
                  />
                ) : isVideo ? (
                  <video
                    src={proxyUrl}
                    controls
                    preload="metadata"
                    className="aspect-video max-h-52 w-full rounded-md bg-black"
                  />
                ) : isAudio ? (
                  <audio src={proxyUrl} controls className="w-full" />
                ) : (
                  <a
                    href={proxyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-10 items-center gap-2 rounded-sm text-sm font-medium text-brand-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                  >
                    <FileText className="h-4 w-4" aria-hidden="true" />
                    <span className="truncate">{asset.original_filename}</span>
                  </a>
                )}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-ink">
                      {asset.original_filename}
                    </p>
                    <p className="font-mono text-xs tabular-nums text-ink-muted">
                      {formatBytes(asset.file_size_bytes)}
                    </p>
                  </div>
                  {!isReadOnly ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onDeleteAsset(asset.id)}
                      aria-label={`Hapus ${asset.original_filename}`}
                      className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-state-danger/30 text-state-danger hover:bg-state-danger-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-state-danger disabled:opacity-50"
                    >
                      {deletingAssetId === asset.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
