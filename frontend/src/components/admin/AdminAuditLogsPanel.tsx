"use client";

import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  FileSearch,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { FormAlert } from "@/components/ui/FormAlert";
import {
  extractBffFieldError,
  isAdminAuthInvalidCode,
} from "@/lib/admin-client-error";
import { parseBffError } from "@/lib/bff-error";
import type {
  AdminAuditLogItem,
  AdminAuditLogsResponse,
} from "@/lib/validators/admin-governance";

export function AdminAuditLogsPanel({
  initialLogs,
}: {
  initialLogs: AdminAuditLogsResponse;
}) {
  const [items, setItems] = useState<AdminAuditLogItem[]>(initialLogs.data);
  const [meta, setMeta] = useState(initialLogs.meta);
  const [searchInput, setSearchInput] = useState("");
  const [actorType, setActorType] = useState<"all" | "human" | "system">("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(initialLogs.meta.current_page || 1);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSessionExpired, setIsSessionExpired] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});

  async function fetchLogs(
    targetPage: number,
    nextSearch: string,
    nextActor: "all" | "human" | "system",
    nextFrom: string,
    nextTo: string,
  ) {
    setIsLoading(true);
    setErrorMessage(null);
    setIsSessionExpired(false);

    try {
      const params = new URLSearchParams({
        page: String(targetPage),
        per_page: "20",
      });
      if (nextSearch.trim()) params.set("search", nextSearch.trim());
      if (nextActor !== "all") params.set("actor_type", nextActor);
      if (nextFrom.trim()) params.set("date_from", nextFrom.trim());
      if (nextTo.trim()) params.set("date_to", nextTo.trim());

      const response = await fetch(`/api/admin/audit-logs?${params.toString()}`, {
        method: "GET",
      });
      if (!response.ok) {
        const parsed = await parseBffError(response);
        if (isAdminAuthInvalidCode(response.status, parsed.code)) {
          setIsSessionExpired(true);
        }
        setErrorMessage(
          extractBffFieldError(parsed, [
            "date_to",
            "date_from",
            "search",
            "actor_type",
            "action",
          ]),
        );
        return;
      }

      const payload = (await response.json()) as AdminAuditLogsResponse;
      setItems(Array.isArray(payload.data) ? payload.data : []);
      if (payload.meta) {
        setMeta(payload.meta);
        setPage(payload.meta.current_page || targetPage);
      }
    } catch {
      setErrorMessage("Tidak dapat terhubung ke layanan audit log.");
    } finally {
      setIsLoading(false);
    }
  }

  function handleFilterSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void fetchLogs(1, searchInput, actorType, dateFrom, dateTo);
  }

  function handleResetFilters() {
    setSearchInput("");
    setActorType("all");
    setDateFrom("");
    setDateTo("");
    void fetchLogs(1, "", "all", "", "");
  }

  const currentPage = meta.current_page || page;
  const lastPage = meta.last_page || 1;

  return (
    <div className="space-y-6">
      <FormAlert
        variant="info"
        title="Jejak Audit Append-Only (RULE-12)"
        message="Seluruh catatan di bawah ini bersifat permanen (immutable) dan tidak dapat diubah atau dihapus. Nilai kredensial sensitif diredaksi otomatis oleh sistem."
      />

      <section className="rounded-xl border border-border-default bg-surface p-5 shadow-xs">
        <form onSubmit={handleFilterSubmit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1 lg:col-span-2">
            <label htmlFor="audit-search" className="text-xs font-semibold text-ink-secondary">
              Cari Aksi / Email / Entitas
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                id="audit-search"
                type="search"
                maxLength={100}
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Mis. admin.user_archived..."
                className="min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface pl-9 pr-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="audit-actor" className="text-xs font-semibold text-ink-secondary">
              Tipe Aktor
            </label>
            <select
              id="audit-actor"
              value={actorType}
              onChange={(e) =>
                setActorType(e.target.value as "all" | "human" | "system")
              }
              className="min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              <option value="all">Semua Aktor</option>
              <option value="human">Manusia (Human)</option>
              <option value="system">Sistem / AI Worker</option>
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="audit-from" className="text-xs font-semibold text-ink-secondary">
              Dari Tanggal
            </label>
            <input
              id="audit-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="audit-to" className="text-xs font-semibold text-ink-secondary">
              Sampai Tanggal
            </label>
            <input
              id="audit-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-5">
            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
            >
              <FileSearch className="h-4 w-4" aria-hidden="true" />
              <span>Terapkan Filter</span>
            </button>
            <button
              type="button"
              disabled={isLoading}
              onClick={handleResetFilters}
              className="inline-flex min-h-11 sm:min-h-10 items-center rounded-lg border border-border-default bg-surface px-4 text-sm font-medium text-ink hover:bg-subtle disabled:opacity-60"
            >
              Reset Filter
            </button>
          </div>
        </form>
      </section>

      {errorMessage ? (
        <div className="space-y-2 rounded-xl border border-border-default bg-surface p-5 shadow-xs">
          <FormAlert variant="danger" message={errorMessage} />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                void fetchLogs(currentPage, searchInput, actorType, dateFrom, dateTo)
              }
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-border-default bg-surface px-3.5 text-sm font-semibold text-ink hover:bg-subtle"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Coba Lagi</span>
            </button>
            {isSessionExpired ? (
              <Link
                href="/login?redirect=/admin/audit-logs"
                className="inline-flex min-h-10 items-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover"
              >
                Masuk Kembali
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}

      <section className="space-y-3 rounded-xl border border-border-default bg-surface p-5 shadow-xs">
        <div className="flex items-center justify-between border-b border-border-default pb-3">
          <p className="text-xs font-semibold text-ink-secondary tabular-nums">
            Menampilkan {items.length} dari {meta.total} entri audit
          </p>
        </div>

        {isLoading ? (
          <div className="space-y-3" aria-label="Memuat audit log">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="h-20 animate-pulse rounded-xl border border-border-default bg-subtle"
              />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border-default bg-subtle/40 px-4 py-8 text-center">
            <p className="text-sm text-ink-secondary">
              Tidak ada entri audit log yang cocok dengan filter saat ini.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const isExpanded = Boolean(expandedIds[item.id]);
              return (
                <article
                  key={item.id}
                  className="min-w-0 space-y-2.5 rounded-xl border border-border-default bg-surface p-4"
                >
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-ink break-all">
                          {item.action}
                        </span>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${
                            item.actor_type === "system"
                              ? "border-state-info/30 bg-state-info-bg text-state-info"
                              : "border-border-default bg-subtle text-ink"
                          }`}
                        >
                          {item.actor_type === "system" ? "Sistem" : "Manusia"}
                        </span>
                      </div>
                      <p className="text-xs text-ink-secondary break-words">
                        Aktor:{" "}
                        <strong className="text-ink">
                          {item.actor?.full_name ??
                            item.actor_email ??
                            "System / AI Worker"}
                        </strong>
                        {item.actor_role ? ` (${item.actor_role})` : ""} &middot;
                        Target:{" "}
                        <span className="font-mono">
                          {item.auditable_type}#{item.auditable_id}
                        </span>
                        {item.ip_address ? (
                          <span className="font-mono">
                            {" "}
                            &middot; IP {item.ip_address}
                          </span>
                        ) : null}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {item.created_at ? (
                        <time
                          dateTime={item.created_at}
                          className="font-mono text-xs text-ink-muted tabular-nums"
                        >
                          {new Date(item.created_at).toLocaleString("id-ID")}
                        </time>
                      ) : null}
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedIds((prev) => ({
                            ...prev,
                            [item.id]: !isExpanded,
                          }))
                        }
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border-default bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-subtle"
                      >
                        {isExpanded ? (
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {isExpanded ? "Tutup Snapshot" : "Lihat Snapshot"}
                        </span>
                      </button>
                    </div>
                  </div>

                  {isExpanded ? (
                    <div className="grid gap-3 rounded-lg border border-border-default bg-subtle p-3 sm:grid-cols-2">
                      <div className="min-w-0 space-y-1">
                        <p className="text-xs font-semibold text-ink-secondary">
                          Nilai Sebelumnya (old_values)
                        </p>
                        <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-md border border-border-default bg-surface p-2 font-mono text-xs text-ink">
                          {JSON.stringify(item.old_values ?? {}, null, 2)}
                        </pre>
                      </div>
                      <div className="min-w-0 space-y-1">
                        <p className="text-xs font-semibold text-ink-secondary">
                          Nilai Baru (new_values)
                        </p>
                        <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-md border border-border-default bg-surface p-2 font-mono text-xs text-ink">
                          {JSON.stringify(item.new_values ?? {}, null, 2)}
                        </pre>
                      </div>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}

        {lastPage > 1 ? (
          <div className="flex items-center justify-between border-t border-border-default pt-3">
            <span className="font-mono text-xs text-ink-secondary tabular-nums">
              Halaman {currentPage} dari {lastPage}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1 || isLoading}
                onClick={() =>
                  void fetchLogs(currentPage - 1, searchInput, actorType, dateFrom, dateTo)
                }
                className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-border-default bg-surface px-3 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-50"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span>Sebelumnya</span>
              </button>
              <button
                type="button"
                disabled={currentPage >= lastPage || isLoading}
                onClick={() =>
                  void fetchLogs(currentPage + 1, searchInput, actorType, dateFrom, dateTo)
                }
                className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-border-default bg-surface px-3 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-50"
              >
                <span>Berikutnya</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}
      </section>

      <p className="flex items-center gap-1.5 text-xs text-ink-muted">
        <ShieldCheck className="h-4 w-4 text-brand-primary" aria-hidden="true" />
        <span>Audit Trail diawasi oleh trigger basis data append-only.</span>
      </p>
    </div>
  );
}
