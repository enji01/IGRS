import { getAgeCategoryBadgeMeta } from "@/lib/validators/evaluator";

export function IgrsAgeBadge({
  code,
  size = "sm",
}: {
  code: string;
  size?: "sm" | "md";
}) {
  const meta = getAgeCategoryBadgeMeta(code);

  return (
    <span
      className={`inline-flex items-center rounded-md border font-mono font-bold tabular-nums ${
        size === "md" ? "px-3 py-1 text-sm" : "px-2 py-0.5 text-xs"
      } ${meta.badgeClass}`}
    >
      IGRS {meta.label}
    </span>
  );
}
