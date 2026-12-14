import type { TaxonomiesData } from "@/lib/validators/submission";

export function WizardTaxonomyFieldset({
  taxonomies,
  genreIds,
  platformIds,
  changelog,
  disabled,
  fieldErrors,
  onToggleGenre,
  onTogglePlatform,
  onChangelogChange,
}: {
  taxonomies: TaxonomiesData;
  genreIds: number[];
  platformIds: number[];
  changelog: string;
  disabled: boolean;
  fieldErrors: Record<string, string[]>;
  onToggleGenre: (id: number) => void;
  onTogglePlatform: (id: number) => void;
  onChangelogChange: (value: string) => void;
}) {
  return (
    <>
      <div>
        <span className="mb-1.5 block text-sm font-semibold text-ink">
          Genre Game (Min. 1) *
        </span>
        <div className="flex flex-wrap gap-2">
          {taxonomies.genres.map((genre) => (
            <label
              key={genre.id}
              className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-border-default bg-canvas px-3 text-sm text-ink focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-primary"
            >
              <input
                type="checkbox"
                checked={genreIds.includes(genre.id)}
                disabled={disabled}
                onChange={() => onToggleGenre(genre.id)}
              />
              <span>{genre.name}</span>
            </label>
          ))}
        </div>
        {fieldErrors.genre_ids?.[0] ? (
          <p className="mt-1 text-xs text-state-danger">
            {fieldErrors.genre_ids[0]}
          </p>
        ) : null}
      </div>

      <div>
        <span className="mb-1.5 block text-sm font-semibold text-ink">
          Platform Target (Min. 1) *
        </span>
        <div className="flex flex-wrap gap-2">
          {taxonomies.platforms.map((platform) => (
            <label
              key={platform.id}
              className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-border-default bg-canvas px-3 text-sm text-ink focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-primary"
            >
              <input
                type="checkbox"
                checked={platformIds.includes(platform.id)}
                disabled={disabled}
                onChange={() => onTogglePlatform(platform.id)}
              />
              <span>{platform.name}</span>
            </label>
          ))}
        </div>
        {fieldErrors.platform_ids?.[0] ? (
          <p className="mt-1 text-xs text-state-danger">
            {fieldErrors.platform_ids[0]}
          </p>
        ) : null}
      </div>

      <div className="sm:col-span-2">
        <label
          htmlFor="meta-changelog"
          className="mb-1.5 block text-sm font-semibold text-ink"
        >
          Catatan Rilis / Changelog (Opsional)
        </label>
        <textarea
          id="meta-changelog"
          rows={2}
          value={changelog}
          disabled={disabled}
          onChange={(e) => onChangelogChange(e.target.value)}
          className="w-full rounded-lg border border-border-default bg-surface p-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:bg-subtle"
        />
        {fieldErrors.changelog?.[0] ? (
          <p className="mt-1 text-xs text-state-danger">
            {fieldErrors.changelog[0]}
          </p>
        ) : null}
      </div>
    </>
  );
}
