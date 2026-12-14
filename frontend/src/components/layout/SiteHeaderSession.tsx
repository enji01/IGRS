import Link from "next/link";
import { LogoutButton } from "@/components/layout/LogoutButton";
import { MobileMenuToggle } from "@/components/layout/MobileMenuToggle";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { AvatarBadge } from "@/components/ui/AvatarBadge";
import { getCurrentUserSession } from "@/lib/session";

export async function SiteHeaderSession() {
  const session = await getCurrentUserSession();

  if (session.status === "authenticated") {
    const { user } = session;
    const isAdmin = (user.roles ?? []).some(
      (role) => role.slug.toLowerCase() === "admin",
    );
    const isEvaluator = (user.roles ?? []).some(
      (role) => role.slug.toLowerCase() === "evaluator",
    );
    const hasStudioProfile = Boolean(user.developer_profile);

    return (
      <div className="flex items-center gap-2">
        <div className="hidden items-center gap-1.5 lg:flex">
          <Link
            href="/dashboard"
            className="inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-2.5 text-sm font-medium text-ink-secondary hover:bg-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            Dashboard
          </Link>
          <Link
            href={hasStudioProfile ? "/developer" : "/developer/register"}
            className="inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-2.5 text-sm font-medium text-ink-secondary hover:bg-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            {hasStudioProfile ? "Studio Hub" : "Studio Developer"}
          </Link>
          {hasStudioProfile ? (
            <Link
              href="/developer/games"
              className="inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-2.5 text-sm font-medium text-ink-secondary hover:bg-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              Pengajuan Game
            </Link>
          ) : null}
          {isEvaluator ? (
            <Link
              href="/evaluator/queue"
              className="inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-2.5 text-sm font-medium text-ink-secondary hover:bg-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              Antrean Evaluasi
            </Link>
          ) : null}
          {isAdmin ? (
            <Link
              href="/admin/developers"
              className="inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-2.5 text-sm font-medium text-ink-secondary hover:bg-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              Verifikasi Studio
            </Link>
          ) : null}
        </div>
        <NotificationBell />
        <div className="hidden items-center gap-2 lg:flex">
          <Link
            href="/profile"
            className="inline-flex min-h-10 items-center gap-2 rounded-lg px-2.5 text-sm font-medium text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            <AvatarBadge
              fullName={user.full_name}
              profilePicture={user.profile_picture}
              size="sm"
            />
            <span className="max-w-32 truncate">{user.full_name}</span>
          </Link>
          <LogoutButton />
        </div>
        <MobileMenuToggle
          isAuthenticated={true}
          userName={user.full_name}
          isAdmin={isAdmin}
          isEvaluator={isEvaluator}
          hasStudioProfile={hasStudioProfile}
        />
      </div>
    );
  }

  return (
    <>
      <div className="hidden items-center gap-2.5 lg:flex">
        <Link
          href="/login"
          className="inline-flex min-h-10 items-center justify-center rounded-lg border border-border-default bg-surface px-4 text-sm font-medium text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        >
          Masuk
        </Link>
        <Link
          href="/register"
          className="inline-flex min-h-10 items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        >
          Daftar
        </Link>
      </div>
      <MobileMenuToggle isAuthenticated={false} />
    </>
  );
}
