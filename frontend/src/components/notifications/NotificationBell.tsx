"use client";

import { ArrowRight, Bell, Check, CheckCheck, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  getNotificationEventMeta,
  sanitizeNotificationActionUrl,
  type InAppNotificationItem,
  type NotificationsResponse,
} from "@/lib/validators/notification";

export function NotificationBell() {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [items, setItems] = useState<InAppNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [isMarkingAll, setIsMarkingAll] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const fetchNotificationsPayload = useCallback(async () => {
    const response = await fetch("/api/notifications?per_page=10", {
      method: "GET",
    });
    if (!response.ok) {
      if (response.status === 401) {
        return { kind: "unauthenticated" as const };
      }
      const errPayload = (await response.json().catch(() => null)) as {
        message?: string;
      } | null;
      return {
        kind: "error" as const,
        message: errPayload?.message ?? "Gagal memuat daftar notifikasi.",
      };
    }

    const payload = (await response.json()) as NotificationsResponse;
    return {
      kind: "ok" as const,
      items: Array.isArray(payload.data) ? payload.data : [],
      unreadCount:
        typeof payload.meta?.unread_count === "number"
          ? payload.meta.unread_count
          : 0,
    };
  }, []);

  const loadNotifications = useCallback(
    async (silent = false) => {
      if (!silent) {
        setIsLoading(true);
        setErrorMessage(null);
      }

      try {
        const result = await fetchNotificationsPayload();
        if (result.kind === "unauthenticated") {
          setErrorMessage(null);
          setItems([]);
          setUnreadCount(0);
          return;
        }
        if (result.kind === "error") {
          if (!silent || items.length === 0) {
            setErrorMessage(result.message);
          }
          return;
        }
        setErrorMessage(null);
        setItems(result.items);
        setUnreadCount(result.unreadCount);
      } catch {
        if (!silent || items.length === 0) {
          setErrorMessage("Tidak dapat terhubung ke layanan notifikasi.");
        }
      } finally {
        if (!silent) {
          setIsLoading(false);
        }
      }
    },
    [fetchNotificationsPayload, items.length],
  );

  useEffect(() => {
    let active = true;
    void fetchNotificationsPayload()
      .then((result) => {
        if (!active) return;
        if (result.kind === "unauthenticated") {
          setItems([]);
          setUnreadCount(0);
        } else if (result.kind === "error") {
          setErrorMessage(result.message);
        } else {
          setItems(result.items);
          setUnreadCount(result.unreadCount);
        }
      })
      .catch(() => {
        if (active) {
          setErrorMessage("Tidak dapat terhubung ke layanan notifikasi.");
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [fetchNotificationsPayload]);

  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    function handleHeaderPanelOpen(event: Event) {
      const custom = event as CustomEvent<string>;
      if (custom.detail !== "bell") {
        setIsOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("igrs:header-panel-open", handleHeaderPanelOpen);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("igrs:header-panel-open", handleHeaderPanelOpen);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  async function handleMarkRead(notificationId: number) {
    if (busyId !== null) return;
    setBusyId(notificationId);
    setMutationError(null);

    try {
      const response = await fetch(`/api/notifications/${notificationId}/read`, {
        method: "PATCH",
      });
      if (!response.ok) {
        setMutationError("Gagal menandai notifikasi sebagai dibaca.");
        return;
      }

      const wasUnread = items.some(
        (item) => item.id === notificationId && !item.is_read,
      );
      setItems((prev) =>
        prev.map((item) =>
          item.id === notificationId && !item.is_read
            ? { ...item, is_read: true, read_at: new Date().toISOString() }
            : item,
        ),
      );
      if (wasUnread) {
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }
    } catch {
      setMutationError("Gagal terhubung saat menandai notifikasi dibaca.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkAllRead() {
    if (isMarkingAll) return;
    setIsMarkingAll(true);
    setMutationError(null);

    try {
      const response = await fetch("/api/notifications/read-all", {
        method: "POST",
      });
      if (!response.ok) {
        setMutationError("Gagal menandai seluruh notifikasi sebagai dibaca.");
        return;
      }
      const nowIso = new Date().toISOString();
      setItems((prev) =>
        prev.map((item) => ({
          ...item,
          is_read: true,
          read_at: item.read_at ?? nowIso,
        })),
      );
      setUnreadCount(0);
    } catch {
      setMutationError("Gagal terhubung saat menandai seluruh notifikasi dibaca.");
    } finally {
      setIsMarkingAll(false);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !isOpen;
          if (next) {
            window.dispatchEvent(
              new CustomEvent("igrs:header-panel-open", { detail: "bell" }),
            );
            void loadNotifications(items.length > 0 && !errorMessage);
          }
          setIsOpen(next);
        }}
        aria-expanded={isOpen}
        aria-controls={isOpen ? "notification-popover-dialog" : undefined}
        aria-label={
          unreadCount > 0
            ? `Pusat Notifikasi (${unreadCount} belum dibaca)`
            : "Pusat Notifikasi"
        }
        className="relative inline-flex min-h-11 min-w-11 lg:min-h-10 lg:min-w-10 items-center justify-center rounded-lg border border-border-default bg-surface text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 ? (
          <span className="absolute -right-1 -top-1 inline-flex min-w-5 items-center justify-center rounded-full bg-state-danger px-1.5 py-0.5 text-xs font-bold leading-none text-white tabular-nums">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        ) : null}
      </button>

      {isOpen ? (
        <div
          id="notification-popover-dialog"
          role="dialog"
          aria-label="Pusat Notifikasi"
          className="fixed inset-x-4 top-16 z-50 max-w-[calc(100vw-2rem)] rounded-2xl border border-border-default bg-surface p-4 shadow-overlay sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border-default pb-3">
            <div>
              <h2 className="text-sm font-bold text-ink">Pusat Notifikasi</h2>
              <p className="text-xs text-ink-secondary tabular-nums">
                {unreadCount} belum dibaca
              </p>
            </div>
            <button
              type="button"
              disabled={isMarkingAll || isLoading}
              onClick={() => void handleMarkAllRead()}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border-default bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tandai Semua Dibaca</span>
            </button>
          </div>

          <div className="mt-3 max-h-80 space-y-2.5 overflow-y-auto pr-0.5">
            {mutationError ? (
              <p
                role="alert"
                className="rounded-lg border border-state-danger/30 bg-state-danger-bg px-3 py-2 text-xs text-state-danger"
              >
                {mutationError}
              </p>
            ) : null}
            {isLoading ? (
              <div className="space-y-2" aria-label="Memuat notifikasi">
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    className="h-16 animate-pulse rounded-xl border border-border-default bg-subtle"
                  />
                ))}
              </div>
            ) : errorMessage ? (
              <div className="space-y-2 rounded-xl border border-state-danger/30 bg-state-danger-bg p-3 text-xs text-state-danger">
                <p>{errorMessage}</p>
                <button
                  type="button"
                  onClick={() => void loadNotifications()}
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-state-danger/30 bg-surface px-3 font-semibold text-state-danger hover:bg-subtle"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Muat Ulang</span>
                </button>
              </div>
            ) : items.length === 0 ? (
              <p className="py-6 text-center text-sm text-ink-secondary">
                Belum ada notifikasi untuk akun Anda.
              </p>
            ) : (
              items.map((item) => {
                const meta = getNotificationEventMeta(item.event_type);
                const safeActionUrl = sanitizeNotificationActionUrl(
                  item.action_url,
                );

                return (
                  <article
                    key={item.id}
                    className={`space-y-1.5 rounded-xl border p-3 ${
                      item.is_read
                        ? "border-border-default bg-surface"
                        : "border-brand-primary/30 bg-subtle"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      {item.created_at ? (
                        <time
                          dateTime={item.created_at}
                          className="font-mono text-xs text-ink-muted tabular-nums"
                        >
                          {new Date(item.created_at).toLocaleDateString("id-ID")}
                        </time>
                      ) : null}
                    </div>
                    <h3 className="text-sm font-semibold text-ink">
                      {item.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-ink-secondary">
                      {item.body}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      {safeActionUrl ? (
                        <Link
                          href={safeActionUrl}
                          onClick={() => setIsOpen(false)}
                          className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-brand-primary hover:underline"
                        >
                          <span>Buka Detail</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      ) : (
                        <span />
                      )}
                      {!item.is_read ? (
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => void handleMarkRead(item.id)}
                          className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border-default bg-surface px-2.5 text-xs font-medium text-ink hover:bg-subtle disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Tandai Dibaca</span>
                        </button>
                      ) : null}
                    </div>
                  </article>
                );
              })
            )}
          </div>

          <div className="mt-3 border-t border-border-default pt-2.5 text-right">
            <Link
              href="/dashboard#notifikasi"
              onClick={() => setIsOpen(false)}
              className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-brand-primary hover:underline"
            >
              <span>Lihat Semua Notifikasi di Dashboard</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
