"use client";

import { ArrowRight, Bell, Check, CheckCheck, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { FormAlert } from "@/components/ui/FormAlert";
import {
  getNotificationEventMeta,
  sanitizeNotificationActionUrl,
  type InAppNotificationItem,
  type NotificationsPaginationMeta,
  type NotificationsResponse,
} from "@/lib/validators/notification";

export function NotificationFeedPanel() {
  const [filterMode, setFilterMode] = useState<"all" | "unread">("all");
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [items, setItems] = useState<InAppNotificationItem[]>([]);
  const [meta, setMeta] = useState<NotificationsPaginationMeta>({
    current_page: 1,
    last_page: 1,
    per_page: 10,
    total: 0,
    unread_count: 0,
  });
  const [busyId, setBusyId] = useState<number | null>(null);
  const [isMarkingAll, setIsMarkingAll] = useState(false);

  const fetchFeedPayload = useCallback(
    async (targetPage: number, mode: "all" | "unread") => {
      const params = new URLSearchParams({
        page: String(targetPage),
        per_page: "10",
      });
      if (mode === "unread") {
        params.set("unread_only", "true");
      }

      const response = await fetch(`/api/notifications?${params.toString()}`, {
        method: "GET",
      });

      if (!response.ok) {
        const errPayload = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;
        return {
          kind: "error" as const,
          message: errPayload?.message ?? "Gagal memuat riwayat notifikasi.",
        };
      }

      const payload = (await response.json()) as NotificationsResponse;
      return {
        kind: "ok" as const,
        items: Array.isArray(payload.data) ? payload.data : [],
        meta: {
          current_page: payload.meta?.current_page ?? targetPage,
          last_page: payload.meta?.last_page ?? 1,
          per_page: payload.meta?.per_page ?? 10,
          total: payload.meta?.total ?? 0,
          unread_count: payload.meta?.unread_count ?? 0,
        },
      };
    },
    [],
  );

  const loadFeed = useCallback(
    async (targetPage: number, mode: "all" | "unread") => {
      setIsLoading(true);
      setErrorMessage(null);

      try {
        const result = await fetchFeedPayload(targetPage, mode);
        if (result.kind === "error") {
          setErrorMessage(result.message);
          return;
        }
        setItems(result.items);
        setMeta(result.meta);
      } catch {
        setErrorMessage("Tidak dapat terhubung ke server notifikasi.");
      } finally {
        setIsLoading(false);
      }
    },
    [fetchFeedPayload],
  );

  useEffect(() => {
    let active = true;
    void fetchFeedPayload(page, filterMode)
      .then((result) => {
        if (!active) return;
        if (result.kind === "error") {
          setErrorMessage(result.message);
        } else {
          setErrorMessage(null);
          setItems(result.items);
          setMeta(result.meta);
        }
      })
      .catch(() => {
        if (active) {
          setErrorMessage("Tidak dapat terhubung ke server notifikasi.");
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
  }, [page, filterMode, fetchFeedPayload]);

  async function handleMarkRead(notificationId: number) {
    if (busyId !== null) return;
    setBusyId(notificationId);
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/notifications/${notificationId}/read`, {
        method: "PATCH",
      });
      if (!response.ok) {
        setErrorMessage("Gagal menandai notifikasi sebagai dibaca.");
        return;
      }
      await loadFeed(page, filterMode);
    } catch {
      setErrorMessage("Gagal terhubung ke server saat menandai notifikasi.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkAllRead() {
    if (isMarkingAll) return;
    setIsMarkingAll(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/notifications/read-all", {
        method: "POST",
      });
      if (!response.ok) {
        setErrorMessage("Gagal menandai seluruh notifikasi sebagai dibaca.");
        return;
      }
      if (page === 1) {
        await loadFeed(1, filterMode);
      } else {
        setIsLoading(true);
        setPage(1);
      }
    } catch {
      setErrorMessage("Gagal terhubung ke server saat memperbarui notifikasi.");
    } finally {
      setIsMarkingAll(false);
    }
  }

  const currentPage = meta.current_page ?? page;
  const lastPage = meta.last_page ?? 1;

  return (
    <section
      id="notifikasi"
      className="space-y-4 rounded-xl border border-border-default bg-surface p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-col gap-3 border-b border-border-default pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <Bell className="h-5 w-5 text-brand-primary" aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold text-ink">
              Notifikasi In-App
            </h2>
            <p className="text-xs text-ink-secondary tabular-nums">
              {meta.unread_count} belum dibaca dari total {meta.total ?? items.length}{" "}
              notifikasi
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border-default bg-subtle p-1">
            <button
              type="button"
              onClick={() => {
                if (filterMode === "all" && page === 1 && !errorMessage) return;
                setErrorMessage(null);
                setIsLoading(true);
                if (filterMode === "all" && page === 1) {
                  void loadFeed(1, "all");
                  return;
                }
                setFilterMode("all");
                setPage(1);
              }}
              className={`min-h-9 rounded-md px-3 text-xs font-semibold transition-colors ${
                filterMode === "all"
                  ? "bg-surface text-ink shadow-xs"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              Semua
            </button>
            <button
              type="button"
              onClick={() => {
                if (filterMode === "unread" && page === 1 && !errorMessage) return;
                setErrorMessage(null);
                setIsLoading(true);
                if (filterMode === "unread" && page === 1) {
                  void loadFeed(1, "unread");
                  return;
                }
                setFilterMode("unread");
                setPage(1);
              }}
              className={`min-h-9 rounded-md px-3 text-xs font-semibold transition-colors ${
                filterMode === "unread"
                  ? "bg-surface text-ink shadow-xs"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              Belum Dibaca
            </button>
          </div>

          <button
            type="button"
            disabled={isMarkingAll || meta.unread_count === 0}
            onClick={() => void handleMarkAllRead()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-border-default bg-surface px-3 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-50"
          >
            <CheckCheck className="h-4 w-4" aria-hidden="true" />
            <span>Tandai Semua Dibaca</span>
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3" aria-label="Memuat daftar notifikasi">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-20 animate-pulse rounded-xl border border-border-default bg-subtle"
            />
          ))}
        </div>
      ) : errorMessage ? (
        <div className="space-y-3">
          <FormAlert variant="danger" message={errorMessage} />
          <button
            type="button"
            onClick={() => void loadFeed(page, filterMode)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-border-default bg-surface px-3.5 text-sm font-semibold text-ink hover:bg-subtle"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        </div>
      ) : items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border-default bg-subtle/40 px-4 py-8 text-center text-sm text-ink-secondary">
          {filterMode === "unread"
            ? "Tidak ada notifikasi yang belum dibaca saat ini."
            : "Belum ada notifikasi aktivitas untuk akun Anda."}
        </p>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const eventMeta = getNotificationEventMeta(item.event_type);
            const safeUrl = sanitizeNotificationActionUrl(item.action_url);

            return (
              <article
                key={item.id}
                className={`space-y-2 rounded-xl border p-4 ${
                  item.is_read
                    ? "border-border-default bg-surface"
                    : "border-brand-primary/30 bg-subtle"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${eventMeta.badgeClass}`}
                    >
                      {eventMeta.label}
                    </span>
                    {!item.is_read ? (
                      <span className="rounded-md bg-brand-primary px-2 py-0.5 text-xs font-semibold text-white">
                        Baru
                      </span>
                    ) : null}
                  </div>
                  {item.created_at ? (
                    <time
                      dateTime={item.created_at}
                      className="font-mono text-xs text-ink-muted tabular-nums"
                    >
                      {new Date(item.created_at).toLocaleString("id-ID")}
                    </time>
                  ) : null}
                </div>

                <h3 className="text-sm font-bold text-ink">{item.title}</h3>
                <p className="text-sm leading-relaxed text-ink-secondary">
                  {item.body}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  {safeUrl ? (
                    <Link
                      href={safeUrl}
                      className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-brand-primary hover:underline"
                    >
                      <span>Buka Detail</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  ) : (
                    <span />
                  )}
                  {!item.is_read ? (
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void handleMarkRead(item.id)}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-border-default bg-surface px-3 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Tandai Dibaca</span>
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}

          {lastPage > 1 ? (
            <div className="flex items-center justify-between border-t border-border-default pt-3">
              <span className="font-mono text-xs text-ink-secondary tabular-nums">
                Halaman {currentPage} dari {lastPage}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => {
                    setErrorMessage(null);
                    setIsLoading(true);
                    setPage((p) => Math.max(1, p - 1));
                  }}
                  className="inline-flex min-h-10 items-center rounded-lg border border-border-default bg-surface px-3 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-50"
                >
                  Sebelumnya
                </button>
                <button
                  type="button"
                  disabled={currentPage >= lastPage}
                  onClick={() => {
                    setErrorMessage(null);
                    setIsLoading(true);
                    setPage((p) => Math.min(lastPage, p + 1));
                  }}
                  className="inline-flex min-h-10 items-center rounded-lg border border-border-default bg-surface px-3 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-50"
                >
                  Berikutnya
                </button>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
