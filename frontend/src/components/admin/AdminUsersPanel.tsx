"use client";

import {
  Archive,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Search,
  Shield,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useModalDialogA11y } from "@/components/developer/submission/useModalDialogA11y";
import { FormAlert } from "@/components/ui/FormAlert";
import {
  extractBffFieldError,
  isAdminAuthInvalidCode,
} from "@/lib/admin-client-error";
import { parseBffError } from "@/lib/bff-error";
import {
  ALLOWED_ROLE_SLUGS,
  type AdminUserItem,
  type AdminUsersListResponse,
} from "@/lib/validators/admin-governance";

const ROLE_LABELS: Record<string, string> = {
  player: "Player",
  developer: "Developer",
  evaluator: "Evaluator",
  admin: "Administrator",
};

interface AdminUsersPanelProps {
  initialUsers: AdminUsersListResponse;
  currentAdminId: number;
}

const USER_ERROR_KEYS = [
  "user",
  "role_slugs",
  "account_status",
  "reason",
  "search",
  "role",
] as const;

export function AdminUsersPanel({
  initialUsers,
  currentAdminId,
}: AdminUsersPanelProps) {
  const router = useRouter();
  const feedbackRef = useRef<HTMLDivElement | null>(null);

  const [usersData, setUsersData] = useState<AdminUsersListResponse>(initialUsers);
  const [searchInput, setSearchInput] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [includeTrashed, setIncludeTrashed] = useState(false);
  const [currentPage, setCurrentPage] = useState(initialUsers.meta.current_page);

  const [roleDrafts, setRoleDrafts] = useState<Record<number, string[]>>(() => {
    const map: Record<number, string[]> = {};
    for (const u of initialUsers.data) {
      map[u.id] = u.roles.map((r) => r.slug);
    }
    return map;
  });

  const [isLoadingList, setIsLoadingList] = useState(false);
  const [busyUserId, setBusyUserId] = useState<number | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<AdminUserItem | null>(null);
  const [suspendTarget, setSuspendTarget] = useState<AdminUserItem | null>(null);
  const [feedback, setFeedback] = useState<{
    variant: "success" | "danger";
    message: string;
    isSessionExpired?: boolean;
  } | null>(null);

  const syncRoleDrafts = useCallback((items: AdminUserItem[]) => {
    setRoleDrafts((prev) => {
      const next = { ...prev };
      for (const u of items) {
        next[u.id] = u.roles.map((r) => r.slug);
      }
      return next;
    });
  }, []);

  const loadUsers = useCallback(
    async (opts?: {
      page?: number;
      search?: string;
      role?: string;
      status?: string;
      includeTrashed?: boolean;
    }) => {
      const nextPage = opts?.page ?? currentPage;
      const nextSearch = opts?.search ?? searchInput;
      const nextRole = opts?.role ?? roleFilter;
      const nextStatus = opts?.status ?? statusFilter;
      const nextTrashed = opts?.includeTrashed ?? includeTrashed;

      setIsLoadingList(true);
      const params = new URLSearchParams();
      params.set("page", String(nextPage));
      params.set("per_page", "15");
      if (nextSearch.trim()) params.set("search", nextSearch.trim());
      if (nextRole) params.set("role", nextRole);
      if (nextStatus) params.set("account_status", nextStatus);
      if (nextTrashed) params.set("include_trashed", "true");

      try {
        const res = await fetch(`/api/admin/users?${params.toString()}`, {
          cache: "no-store",
        });

        if (!res.ok) {
          const parsed = await parseBffError(res);
          setFeedback({
            variant: "danger",
            message: extractBffFieldError(parsed, USER_ERROR_KEYS),
            isSessionExpired: isAdminAuthInvalidCode(res.status, parsed.code),
          });
          return;
        }

        const payload = (await res.json()) as AdminUsersListResponse;
        setUsersData(payload);
        setCurrentPage(payload.meta.current_page);
        syncRoleDrafts(payload.data);
      } catch {
        setFeedback({
          variant: "danger",
          message: "Jaringan terganggu saat memuat daftar pengguna.",
        });
      } finally {
        setIsLoadingList(false);
      }
    },
    [currentPage, includeTrashed, roleFilter, searchInput, statusFilter, syncRoleDrafts],
  );

  function handleSearchSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void loadUsers({ page: 1 });
  }

  function handleToggleRole(userId: number, slug: string) {
    setRoleDrafts((prev) => {
      const existing = prev[userId] ?? [];
      const exists = existing.includes(slug);
      const updated = exists
        ? existing.filter((s) => s !== slug)
        : [...existing, slug];
      return { ...prev, [userId]: updated };
    });
  }

  async function handleSaveRoles(user: AdminUserItem) {
    const selected = roleDrafts[user.id] ?? user.roles.map((r) => r.slug);
    if (selected.length === 0) {
      setFeedback({
        variant: "danger",
        message: "Pengguna harus memiliki minimal satu peran aktif.",
      });
      feedbackRef.current?.focus();
      return;
    }

    setBusyUserId(user.id);
    setFeedback(null);

    try {
      const res = await fetch(`/api/admin/users/${user.id}/roles`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role_slugs: selected }),
      });

      if (!res.ok) {
        const parsed = await parseBffError(res);
        setFeedback({
          variant: "danger",
          message: extractBffFieldError(parsed, USER_ERROR_KEYS),
          isSessionExpired: isAdminAuthInvalidCode(res.status, parsed.code),
        });
        feedbackRef.current?.focus();
        return;
      }

      setFeedback({
        variant: "success",
        message: `Peran akun ${user.full_name} berhasil diperbarui.`,
      });
      await loadUsers({ page: currentPage });
      router.refresh();
    } catch {
      setFeedback({
        variant: "danger",
        message: "Koneksi gagal saat menyimpan peran.",
      });
    } finally {
      setBusyUserId(null);
      feedbackRef.current?.focus();
    }
  }

  async function handleReactivateUser(user: AdminUserItem) {
    setBusyUserId(user.id);
    setFeedback(null);

    try {
      const res = await fetch(`/api/admin/users/${user.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account_status: "active" }),
      });

      if (!res.ok) {
        const parsed = await parseBffError(res);
        setFeedback({
          variant: "danger",
          message: extractBffFieldError(parsed, USER_ERROR_KEYS),
          isSessionExpired: isAdminAuthInvalidCode(res.status, parsed.code),
        });
        feedbackRef.current?.focus();
        return;
      }

      setFeedback({
        variant: "success",
        message: `Status akun ${user.full_name} diubah menjadi Aktif.`,
      });
      await loadUsers({ page: currentPage });
      router.refresh();
    } catch {
      setFeedback({
        variant: "danger",
        message: "Koneksi gagal saat memperbarui status akun.",
      });
    } finally {
      setBusyUserId(null);
      feedbackRef.current?.focus();
    }
  }

  async function handleRestoreUser(user: AdminUserItem) {
    setBusyUserId(user.id);
    setFeedback(null);

    try {
      const res = await fetch(`/api/admin/users/${user.id}/restore`, {
        method: "POST",
      });

      if (!res.ok) {
        const parsed = await parseBffError(res);
        setFeedback({
          variant: "danger",
          message: extractBffFieldError(parsed, USER_ERROR_KEYS),
          isSessionExpired: isAdminAuthInvalidCode(res.status, parsed.code),
        });
        feedbackRef.current?.focus();
        return;
      }

      setFeedback({
        variant: "success",
        message: `Akun ${user.full_name} berhasil dipulihkan.`,
      });
      await loadUsers({ page: currentPage });
      router.refresh();
    } catch {
      setFeedback({
        variant: "danger",
        message: "Koneksi gagal saat memulihkan akun.",
      });
    } finally {
      setBusyUserId(null);
      feedbackRef.current?.focus();
    }
  }

  return (
    <section aria-labelledby="admin-users-heading" className="space-y-6">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Users className="h-5 w-5 text-brand-primary" aria-hidden="true" />
          <h1
            id="admin-users-heading"
            className="text-2xl font-bold tracking-tight text-ink sm:text-3xl"
          >
            Manajemen Pengguna & Peran
          </h1>
        </div>
        <p className="max-w-2xl text-sm leading-relaxed text-ink-secondary">
          Kelola peran RBAC, status aktif/ditangguhkan, serta pengarsipan lunak
          (soft-delete) akun dengan proteksi anti-self-lockout.
        </p>
      </div>

      <form
        onSubmit={handleSearchSubmit}
        className="grid gap-3 rounded-xl border border-border-default bg-surface p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-4"
      >
        <div>
          <label
            htmlFor="admin-users-search"
            className="mb-1 block text-xs font-semibold text-ink-secondary"
          >
            Cari Nama / Email / Username
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              id="admin-users-search"
              type="search"
              maxLength={100}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Contoh: developer"
              className="h-10 w-full rounded-lg border border-border-default bg-surface pr-3 pl-9 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="admin-users-role-filter"
            className="mb-1 block text-xs font-semibold text-ink-secondary"
          >
            Filter Peran
          </label>
          <select
            id="admin-users-role-filter"
            value={roleFilter}
            onChange={(e) => {
              const val = e.target.value;
              setRoleFilter(val);
              void loadUsers({ page: 1, role: val });
            }}
            className="h-10 w-full rounded-lg border border-border-default bg-surface px-3 text-sm text-ink focus:border-brand-primary focus:outline-none"
          >
            <option value="">Semua Peran</option>
            {ALLOWED_ROLE_SLUGS.map((slug) => (
              <option key={slug} value={slug}>
                {ROLE_LABELS[slug] ?? slug}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="admin-users-status-filter"
            className="mb-1 block text-xs font-semibold text-ink-secondary"
          >
            Status Akun
          </label>
          <select
            id="admin-users-status-filter"
            value={statusFilter}
            onChange={(e) => {
              const val = e.target.value;
              setStatusFilter(val);
              void loadUsers({ page: 1, status: val });
            }}
            className="h-10 w-full rounded-lg border border-border-default bg-surface px-3 text-sm text-ink focus:border-brand-primary focus:outline-none"
          >
            <option value="">Semua Status</option>
            <option value="active">Aktif</option>
            <option value="suspended">Ditangguhkan</option>
          </select>
        </div>

        <div className="flex flex-col justify-between gap-2">
          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-xs font-semibold text-ink">
            <input
              type="checkbox"
              checked={includeTrashed}
              onChange={(e) => {
                const checked = e.target.checked;
                setIncludeTrashed(checked);
                void loadUsers({ page: 1, includeTrashed: checked });
              }}
              className="h-4 w-4 rounded border-border-default text-brand-primary"
            />
            <span>Tampilkan akun terarsip</span>
          </label>
          <button
            type="submit"
            disabled={isLoadingList}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-60"
          >
            {isLoadingList ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Terapkan Filter</span>
          </button>
        </div>
      </form>

      <div
        ref={feedbackRef}
        tabIndex={-1}
        className="rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2"
      >
        {feedback ? (
          <FormAlert variant={feedback.variant} message={feedback.message}>
            {feedback.isSessionExpired ? (
              <Link
                href="/login?redirect=/admin/users"
                className="inline-flex font-semibold underline hover:text-ink"
              >
                Masuk Ulang ke Akun Admin
              </Link>
            ) : null}
          </FormAlert>
        ) : null}
      </div>

      {usersData.data.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border-default bg-surface p-8 text-center">
          <p className="text-sm font-medium text-ink">
            Tidak ada akun pengguna yang sesuai dengan filter saat ini.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {usersData.data.map((user) => {
            const isSelf = user.id === currentAdminId;
            const isArchived = Boolean(user.deleted_at);
            const isBusy = busyUserId === user.id;
            const selectedRoles =
              roleDrafts[user.id] ?? user.roles.map((r) => r.slug);

            return (
              <article
                key={user.id}
                className="rounded-xl border border-border-default bg-surface p-5 shadow-xs"
              >
                <div className="flex flex-col justify-between gap-4 border-b border-border-default pb-4 sm:flex-row sm:items-start">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-ink">
                        {user.full_name}
                      </h2>
                      <span className="rounded-full bg-subtle px-2.5 py-0.5 font-mono text-xs font-medium text-ink-secondary">
                        @{user.username}
                      </span>
                      {isSelf ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-brand-subtle px-2.5 py-0.5 text-xs font-semibold text-brand-primary">
                          <Shield className="h-3 w-3" aria-hidden="true" />
                          Akun Anda
                        </span>
                      ) : null}
                      {isArchived ? (
                        <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                          Diarsipkan
                        </span>
                      ) : user.account_status === "suspended" ? (
                        <span className="inline-flex items-center rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
                          Ditangguhkan
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Aktif
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-ink-secondary break-all">
                      {user.email}
                    </p>
                    {user.developer_profile ? (
                      <p className="text-xs text-ink-muted">
                        Studio: {user.developer_profile.studio_name} (
                        {user.developer_profile.verification_status})
                      </p>
                    ) : null}
                  </div>

                  {isArchived ? (
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        aria-label={`Pulihkan ${user.full_name}`}
                        disabled={isBusy}
                        onClick={() => void handleRestoreUser(user)}
                        className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2
                            className="h-4 w-4 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>Pulihkan Akun</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isSelf || isBusy}
                        onClick={() => {
                          if (user.account_status === "active") {
                            setSuspendTarget(user);
                          } else {
                            void handleReactivateUser(user);
                          }
                        }}
                        title={
                          isSelf
                            ? "Tidak dapat mengubah status akun sendiri."
                            : undefined
                        }
                        className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-lg border border-border-default bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {user.account_status === "active"
                          ? "Tangguhkan Akun"
                          : "Aktifkan Kembali"}
                      </button>
                      <button
                        type="button"
                        aria-label={`Arsipkan ${user.full_name}`}
                        disabled={isSelf || isBusy}
                        onClick={() => setArchiveTarget(user)}
                        title={
                          isSelf
                            ? "Tidak dapat mengarsipkan akun sendiri."
                            : undefined
                        }
                        className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Arsipkan</span>
                      </button>
                    </div>
                  )}
                </div>

                {!isArchived ? (
                  <div className="mt-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-xs font-semibold text-ink-secondary">
                        Peran RBAC:
                      </span>
                      {ALLOWED_ROLE_SLUGS.map((slug) => {
                        const checked = selectedRoles.includes(slug);
                        return (
                          <label
                            key={slug}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border-default bg-canvas px-2.5 py-1.5 text-xs font-medium text-ink"
                          >
                            <input
                              type="checkbox"
                              disabled={isSelf || isBusy}
                              checked={checked}
                              onChange={() => handleToggleRole(user.id, slug)}
                              className="h-3.5 w-3.5 rounded border-border-default text-brand-primary"
                            />
                            <span>{ROLE_LABELS[slug] ?? slug}</span>
                          </label>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      disabled={isSelf || isBusy}
                      onClick={() => void handleSaveRoles(user)}
                      className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg border border-brand-primary bg-surface px-4 text-xs font-semibold text-brand-primary transition-colors hover:bg-brand-subtle disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Simpan Peran
                    </button>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}

      {usersData.meta.last_page > 1 ? (
        <div className="flex items-center justify-between rounded-xl border border-border-default bg-surface px-4 py-3 text-xs font-medium text-ink-secondary">
          <span className="tabular-nums">
            Halaman {usersData.meta.current_page} dari{" "}
            {usersData.meta.last_page} ({usersData.meta.total} akun)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentPage <= 1 || isLoadingList}
              onClick={() => void loadUsers({ page: currentPage - 1 })}
              className="inline-flex min-h-11 sm:min-h-10 items-center rounded-lg border border-border-default px-3.5 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-50"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={
                currentPage >= usersData.meta.last_page || isLoadingList
              }
              onClick={() => void loadUsers({ page: currentPage + 1 })}
              className="inline-flex min-h-11 sm:min-h-10 items-center rounded-lg border border-border-default px-3.5 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-50"
            >
              Berikutnya
            </button>
          </div>
        </div>
      ) : null}

      {suspendTarget ? (
        <SuspendUserModal
          user={suspendTarget}
          onClose={() => setSuspendTarget(null)}
          onSuccess={async () => {
            const name = suspendTarget.full_name;
            setSuspendTarget(null);
            setFeedback({
              variant: "success",
              message: `Status akun ${name} diubah menjadi Ditangguhkan.`,
            });
            await loadUsers({ page: currentPage });
            router.refresh();
            feedbackRef.current?.focus();
          }}
        />
      ) : null}

      {archiveTarget ? (
        <ArchiveUserModal
          user={archiveTarget}
          onClose={() => setArchiveTarget(null)}
          onSuccess={async () => {
            const name = archiveTarget.full_name;
            const remainingOnPage = usersData.data.length - 1;
            const nextPage =
              !includeTrashed && remainingOnPage === 0 && currentPage > 1
                ? currentPage - 1
                : currentPage;
            setArchiveTarget(null);
            setFeedback({
              variant: "success",
              message: `Akun ${name} berhasil diarsipkan.`,
            });
            await loadUsers({ page: nextPage });
            router.refresh();
            feedbackRef.current?.focus();
          }}
        />
      ) : null}
    </section>
  );
}

function ArchiveUserModal({
  user,
  onClose,
  onSuccess,
}: {
  user: AdminUserItem;
  onClose: () => void;
  onSuccess: () => Promise<void>;
}) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSessionExpired, setIsSessionExpired] = useState(false);

  const { suppressReturnFocus } = useModalDialogA11y({
    dialogRef,
    initialFocusRef: cancelBtnRef,
    isBusy,
    onClose,
  });

  async function handleConfirmArchive() {
    setIsBusy(true);
    setErrorMessage(null);
    setIsSessionExpired(false);

    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        const parsed = await parseBffError(res);
        setErrorMessage(extractBffFieldError(parsed, USER_ERROR_KEYS));
        setIsSessionExpired(isAdminAuthInvalidCode(res.status, parsed.code));
        setIsBusy(false);
        return;
      }

      suppressReturnFocus();
      await onSuccess();
    } catch {
      setErrorMessage("Koneksi terganggu saat mengarsipkan akun.");
      setIsBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="presentation"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Konfirmasi Arsipkan Akun"
        className="w-full max-w-md rounded-xl border border-border-default bg-surface p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold text-ink">
            Konfirmasi Arsipkan Akun
          </h2>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            aria-label="Tutup dialog"
            className="rounded-lg p-1 text-ink-muted hover:bg-subtle hover:text-ink disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
          Akun <strong className="text-ink">{user.full_name}</strong> (@
          {user.username}) akan diarsipkan (soft-delete) dan seluruh token
          sesinya akan dicabut. Anda tetap dapat memulihkannya nanti melalui
          filter akun terarsip.
        </p>

        {errorMessage ? (
          <div className="mt-4">
            <FormAlert variant="danger" message={errorMessage}>
              {isSessionExpired ? (
                <Link
                  href="/login?redirect=/admin/users"
                  className="inline-flex font-semibold underline hover:text-ink"
                >
                  Masuk Ulang ke Akun Admin
                </Link>
              ) : null}
            </FormAlert>
          </div>
        ) : null}

        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button
            ref={cancelBtnRef}
            type="button"
            disabled={isBusy}
            onClick={onClose}
            className="inline-flex min-h-10 items-center justify-center rounded-lg border border-border-default bg-surface px-4 text-sm font-semibold text-ink hover:bg-subtle disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleConfirmArchive()}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
          >
            {isBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Archive className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Ya, Arsipkan Akun</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function SuspendUserModal({
  user,
  onClose,
  onSuccess,
}: {
  user: AdminUserItem;
  onClose: () => void;
  onSuccess: () => Promise<void>;
}) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const reasonRef = useRef<HTMLTextAreaElement | null>(null);
  const [reason, setReason] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSessionExpired, setIsSessionExpired] = useState(false);

  const { suppressReturnFocus } = useModalDialogA11y({
    dialogRef,
    initialFocusRef: reasonRef,
    isBusy,
    onClose,
  });

  async function handleConfirmSuspend(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < 5) {
      setErrorMessage("Alasan penangguhan wajib diisi minimal 5 karakter.");
      reasonRef.current?.focus();
      return;
    }

    setIsBusy(true);
    setErrorMessage(null);
    setIsSessionExpired(false);

    try {
      const res = await fetch(`/api/admin/users/${user.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          account_status: "suspended",
          reason: trimmed,
        }),
      });

      if (!res.ok) {
        const parsed = await parseBffError(res);
        setErrorMessage(extractBffFieldError(parsed, USER_ERROR_KEYS));
        setIsSessionExpired(isAdminAuthInvalidCode(res.status, parsed.code));
        setIsBusy(false);
        return;
      }

      suppressReturnFocus();
      await onSuccess();
    } catch {
      setErrorMessage("Koneksi terganggu saat menangguhkan akun.");
      setIsBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="presentation"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Konfirmasi Tangguhkan Akun"
        className="w-full max-w-md rounded-xl border border-border-default bg-surface p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold text-ink">
            Konfirmasi Tangguhkan Akun
          </h2>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            aria-label="Tutup dialog"
            className="rounded-lg p-1 text-ink-muted hover:bg-subtle hover:text-ink disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
          Akun <strong className="text-ink">{user.full_name}</strong> (@
          {user.username}) akan ditangguhkan sementara dan akses sesinya akan
          dicabut hingga diaktifkan kembali oleh Admin.
        </p>

        <form onSubmit={handleConfirmSuspend} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="suspend-reason-input"
              className="mb-1 block text-xs font-semibold text-ink-secondary"
            >
              Alasan Penangguhan (wajib, min. 5 karakter)
            </label>
            <textarea
              ref={reasonRef}
              id="suspend-reason-input"
              rows={3}
              maxLength={500}
              required
              disabled={isBusy}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Contoh: Pelanggaran berulang terhadap pedoman komunitas."
              className="w-full rounded-lg border border-border-default bg-surface p-3 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            />
          </div>

          {errorMessage ? (
            <FormAlert variant="danger" message={errorMessage}>
              {isSessionExpired ? (
                <Link
                  href="/login?redirect=/admin/users"
                  className="inline-flex font-semibold underline hover:text-ink"
                >
                  Masuk Ulang ke Akun Admin
                </Link>
              ) : null}
            </FormAlert>
          ) : null}

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={onClose}
              className="inline-flex min-h-10 items-center justify-center rounded-lg border border-border-default bg-surface px-4 text-sm font-semibold text-ink hover:bg-subtle disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isBusy}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-4 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
            >
              {isBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              <span>Ya, Tangguhkan Akun</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
