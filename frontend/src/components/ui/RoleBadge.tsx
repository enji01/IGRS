import { getRoleDisplayName, type AuthRole } from "@/lib/validators/auth";

const ROLE_STYLES: Record<string, string> = {
  admin: "border-state-danger/30 bg-state-danger-bg text-state-danger",
  evaluator: "border-state-info/30 bg-state-info-bg text-state-info",
  developer: "border-state-warning/30 bg-state-warning-bg text-state-warning",
  player: "border-border-default bg-subtle text-ink-secondary",
};

export function RoleBadge({ role }: { role: Pick<AuthRole, "slug" | "name"> }) {
  const slug = role.slug.toLowerCase();
  const style = ROLE_STYLES[slug] ?? ROLE_STYLES.player;

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold ${style}`}
    >
      {getRoleDisplayName(role)}
    </span>
  );
}
