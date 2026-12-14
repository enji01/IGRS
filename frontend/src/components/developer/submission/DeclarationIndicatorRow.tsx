import type {
  ClassificationIndicatorItem,
  ContentSeverity,
} from "@/lib/validators/submission";

export interface IndicatorDraftRow {
  indicator_id: number;
  is_present: boolean;
  severity: ContentSeverity;
  developer_notes: string;
}

export function DeclarationIndicatorRow({
  indicator,
  row,
  disabled,
  onTogglePresent,
  onSeverityChange,
}: {
  indicator: ClassificationIndicatorItem;
  row: IndicatorDraftRow;
  disabled: boolean;
  onTogglePresent: (checked: boolean) => void;
  onSeverityChange: (severity: ContentSeverity) => void;
}) {
  return (
    <div className="space-y-2.5 rounded-xl border border-border-default bg-canvas p-4">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-bold text-ink">
            <input
              type="checkbox"
              checked={row.is_present}
              disabled={disabled}
              onChange={(e) => onTogglePresent(e.target.checked)}
              className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            />
            <span>{indicator.name}</span>
          </label>
          {indicator.default_min_age_category ? (
            <span className="ml-2 rounded-md border border-border-default bg-surface px-2 py-0.5 font-mono text-xs text-ink-secondary">
              Min. {indicator.default_min_age_category.code}
            </span>
          ) : null}
        </div>

        <select
          aria-label={`Keparahan ${indicator.name}`}
          value={row.severity}
          disabled={!row.is_present || disabled}
          onChange={(e) => onSeverityChange(e.target.value as ContentSeverity)}
          className="min-h-10 rounded-lg border border-border-default bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:bg-subtle"
        >
          {!row.is_present ? (
            <option value="none">Tidak Ada (None)</option>
          ) : null}
          <option value="mild">Ringan (Mild)</option>
          <option value="moderate">Sedang (Moderate)</option>
          <option value="strong">Kuat / Intens (Strong)</option>
        </select>
      </div>
      {indicator.description ? (
        <p className="text-xs text-ink-secondary">{indicator.description}</p>
      ) : null}
    </div>
  );
}
