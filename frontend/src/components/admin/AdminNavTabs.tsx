import Link from "next/link";

export type AdminNavTabKey =
  | "dashboard"
  | "developers"
  | "users"
  | "reports"
  | "settings"
  | "audit-logs";

const ADMIN_TABS: { key: AdminNavTabKey; label: string; href: string }[] = [
  { key: "dashboard", label: "Ringkasan", href: "/admin" },
  { key: "developers", label: "Verifikasi Studio", href: "/admin/developers" },
  { key: "users", label: "Pengguna & Peran", href: "/admin/users" },
  { key: "reports", label: "Moderasi Laporan", href: "/admin/reports" },
  { key: "settings", label: "Pengaturan IGRS", href: "/admin/settings" },
  { key: "audit-logs", label: "Audit Log", href: "/admin/audit-logs" },
];

export function AdminNavTabs({ active }: { active: AdminNavTabKey }) {
  return (
    <nav
      aria-label="Navigasi Panel Admin"
      className="flex flex-wrap items-center gap-2 rounded-xl border border-border-default bg-surface p-2 shadow-xs"
    >
      {ADMIN_TABS.map((tab) => {
        const isActive = tab.key === active;
        return (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={isActive ? "page" : undefined}
            className={`inline-flex min-h-11 sm:min-h-10 items-center rounded-lg px-3.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary ${
              isActive
                ? "bg-brand-primary text-white"
                : "text-ink-secondary hover:bg-subtle hover:text-ink"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
