"use client";

import { ImageOff, Images } from "lucide-react";
import { useState } from "react";
import type { PublicGameScreenshot } from "@/lib/validators/public-catalog";

export function ScreenshotGallery({
  title,
  screenshots,
}: {
  title: string;
  screenshots: PublicGameScreenshot[];
}) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});

  if (screenshots.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border-default bg-subtle/50 px-6 py-10 text-center text-ink-muted">
        <Images className="h-7 w-7" aria-hidden="true" />
        <p className="text-sm font-medium">
          Belum ada tangkapan layar gameplay yang dipublikasikan untuk versi ini.
        </p>
      </div>
    );
  }

  const active = screenshots[selectedIndex] ?? screenshots[0];
  const isBroken = Boolean(failedUrls[active.image_url]);

  return (
    <div className="space-y-3">
      <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-border-default bg-subtle">
        {isBroken ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-ink-muted">
            <ImageOff className="h-8 w-8" aria-hidden="true" />
            <span className="text-xs font-medium">
              Tangkapan layar gagal dimuat
            </span>
          </div>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={active.image_url}
            alt={`Tangkapan layar ${selectedIndex + 1} ${title}`}
            onError={() =>
              setFailedUrls((prev) => ({ ...prev, [active.image_url]: true }))
            }
            className="h-full w-full object-cover"
          />
        )}
      </div>

      {screenshots.length > 1 ? (
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Pilih tangkapan layar"
        >
          {screenshots.map((shot, idx) => {
            const isSelected = idx === selectedIndex;
            const thumbBroken = Boolean(failedUrls[shot.image_url]);
            return (
              <button
                key={shot.id}
                type="button"
                onClick={() => setSelectedIndex(idx)}
                aria-label={`Lihat tangkapan layar ${idx + 1}`}
                aria-pressed={isSelected}
                className={`relative aspect-[16/9] w-24 shrink-0 overflow-hidden rounded-lg border-2 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:w-28 ${
                  isSelected
                    ? "border-brand-primary ring-2 ring-brand-primary/25"
                    : "border-border-default opacity-80 hover:opacity-100"
                }`}
              >
                {thumbBroken ? (
                  <span className="flex h-full w-full items-center justify-center bg-subtle text-xs text-ink-muted">
                    #{idx + 1}
                  </span>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={shot.image_url}
                    alt={`Thumbnail ${idx + 1}`}
                    onError={() =>
                      setFailedUrls((prev) => ({
                        ...prev,
                        [shot.image_url]: true,
                      }))
                    }
                    className="h-full w-full object-cover"
                  />
                )}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
