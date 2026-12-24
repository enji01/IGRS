import { cookies } from "next/headers";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import { isSessionInvalidationCode } from "@/lib/bff-security";
import type { SessionInvalidReason } from "@/lib/developer-server";
import { callLaravelApi, type UpstreamResult } from "@/lib/laravel-client";
import { getCurrentUserSession } from "@/lib/session";
import type {
  AdminAuditLogsResponse,
  AdminDashboardData,
  AdminSettingsData,
  AdminUsersListResponse,
} from "@/lib/validators/admin-governance";
import {
  adminReportsQuerySchema,
  sanitizeAdminReportsPayload,
  type AdminReportsResponse,
} from "@/lib/validators/community-feedback";

export type AdminSessionGateResult =
  | { status: "unauthenticated" }
  | { status: "invalid"; reason: SessionInvalidReason }
  | { status: "forbidden" }
  | { status: "error"; message: string }
  | { status: "ok"; token: string; currentAdminId: number };

export type AdminPageResult<T> =
  | { status: "unauthenticated" }
  | { status: "invalid"; reason: SessionInvalidReason }
  | { status: "forbidden" }
  | { status: "error"; message: string }
  | ({ status: "ready"; currentAdminId: number } & T);

function mapInvalidAccountReason(code?: string): SessionInvalidReason {
  return code === "ACCOUNT_SUSPENDED" ? "suspended" : "unverified";
}

export async function resolveAdminPageSession(): Promise<AdminSessionGateResult> {
  const session = await getCurrentUserSession();

  if (session.status === "unauthenticated") {
    return { status: "unauthenticated" };
  }
  if (session.status === "invalid") {
    return { status: "invalid", reason: session.reason };
  }
  if (session.status === "error") {
    return {
      status: "error",
      message: "Terjadi gangguan saat memverifikasi sesi Administrator.",
    };
  }

  const isAdmin = (session.user.roles ?? []).some(
    (role) => role.slug.toLowerCase() === "admin",
  );
  if (!isAdmin) {
    return { status: "forbidden" };
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token) {
    return { status: "unauthenticated" };
  }

  return {
    status: "ok",
    token,
    currentAdminId: session.user.id,
  };
}

function mapAdminUpstreamFailure<T>(
  upstream: UpstreamResult<{ message?: string; code?: string } & T>,
  fallbackMessage: string,
): { status: "invalid"; reason: SessionInvalidReason } | { status: "forbidden" } | { status: "error"; message: string } {
  if (upstream.status === 401) {
    return { status: "invalid", reason: "expired" };
  }
  if (upstream.status === 403) {
    const code = upstream.data?.code;
    if (isSessionInvalidationCode(code)) {
      return { status: "invalid", reason: mapInvalidAccountReason(code) };
    }
    return { status: "forbidden" };
  }
  return {
    status: "error",
    message: upstream.data?.message ?? fallbackMessage,
  };
}

export async function fetchAdminDashboardPageState(): Promise<
  AdminPageResult<{ dashboard: AdminDashboardData }>
> {
  const ctx = await resolveAdminPageSession();
  if (ctx.status !== "ok") return ctx;

  const upstream = await callLaravelApi<{
    message?: string;
    code?: string;
    data?: AdminDashboardData;
  }>("/api/v1/admin/dashboard", { method: "GET", token: ctx.token });

  if (upstream.ok && upstream.data?.data) {
    return {
      status: "ready",
      currentAdminId: ctx.currentAdminId,
      dashboard: upstream.data.data,
    };
  }

  return mapAdminUpstreamFailure(
    upstream,
    "Gagal memuat ringkasan Admin Governance Dashboard.",
  );
}

export async function fetchAdminUsersPageState(): Promise<
  AdminPageResult<{ users: AdminUsersListResponse }>
> {
  const ctx = await resolveAdminPageSession();
  if (ctx.status !== "ok") return ctx;

  const upstream = await callLaravelApi<
    AdminUsersListResponse & { message?: string; code?: string }
  >("/api/v1/admin/users?per_page=15", { method: "GET", token: ctx.token });

  if (upstream.ok && Array.isArray(upstream.data?.data) && upstream.data?.meta) {
    return {
      status: "ready",
      currentAdminId: ctx.currentAdminId,
      users: {
        data: upstream.data.data,
        links: upstream.data.links,
        meta: upstream.data.meta,
      },
    };
  }

  return mapAdminUpstreamFailure(
    upstream,
    "Gagal memuat daftar pengguna dari server.",
  );
}

export async function fetchAdminSettingsPageState(): Promise<
  AdminPageResult<{ settings: AdminSettingsData }>
> {
  const ctx = await resolveAdminPageSession();
  if (ctx.status !== "ok") return ctx;

  const upstream = await callLaravelApi<{
    message?: string;
    code?: string;
    data?: AdminSettingsData;
  }>("/api/v1/admin/settings", { method: "GET", token: ctx.token });

  if (upstream.ok && upstream.data?.data) {
    return {
      status: "ready",
      currentAdminId: ctx.currentAdminId,
      settings: upstream.data.data,
    };
  }

  return mapAdminUpstreamFailure(
    upstream,
    "Gagal memuat pengaturan kategori dan indikator IGRS.",
  );
}

export async function fetchAdminAuditLogsPageState(): Promise<
  AdminPageResult<{ auditLogs: AdminAuditLogsResponse }>
> {
  const ctx = await resolveAdminPageSession();
  if (ctx.status !== "ok") return ctx;

  const upstream = await callLaravelApi<
    AdminAuditLogsResponse & { message?: string; code?: string }
  >("/api/v1/admin/audit-logs?per_page=20", { method: "GET", token: ctx.token });

  if (upstream.ok && Array.isArray(upstream.data?.data) && upstream.data?.meta) {
    return {
      status: "ready",
      currentAdminId: ctx.currentAdminId,
      auditLogs: {
        data: upstream.data.data,
        links: upstream.data.links,
        meta: upstream.data.meta,
      },
    };
  }

  return mapAdminUpstreamFailure(
    upstream,
    "Gagal memuat catatan audit log dari server.",
  );
}

export async function fetchAdminReportsPageState(
  rawSearchParams: Record<string, string | string[] | undefined> = {},
): Promise<AdminPageResult<{ reports: AdminReportsResponse; initialStatus: string }>> {
  const ctx = await resolveAdminPageSession();
  if (ctx.status !== "ok") return ctx;

  const parsedFilters = adminReportsQuerySchema.safeParse({
    status: Array.isArray(rawSearchParams.status)
      ? rawSearchParams.status[0]
      : rawSearchParams.status,
    target_type: Array.isArray(rawSearchParams.target_type)
      ? rawSearchParams.target_type[0]
      : rawSearchParams.target_type,
    search: Array.isArray(rawSearchParams.search)
      ? rawSearchParams.search[0]
      : rawSearchParams.search,
    page: Array.isArray(rawSearchParams.page)
      ? rawSearchParams.page[0]
      : rawSearchParams.page,
    per_page: Array.isArray(rawSearchParams.per_page)
      ? rawSearchParams.per_page[0]
      : rawSearchParams.per_page,
  });

  const filters = parsedFilters.success
    ? parsedFilters.data
    : {
        status: "all" as const,
        target_type: "all" as const,
        page: 1,
        per_page: 15,
        search: undefined,
      };

  const query = new URLSearchParams();
  query.set("status", filters.status);
  query.set("target_type", filters.target_type);
  if (filters.search) {
    query.set("search", filters.search);
  }
  query.set("page", String(filters.page));
  query.set("per_page", String(filters.per_page));

  const upstream = await callLaravelApi<
    Record<string, unknown> & { message?: string; code?: string }
  >(`/api/v1/admin/reports?${query.toString()}`, {
    method: "GET",
    token: ctx.token,
  });

  if (upstream.ok && upstream.data) {
    return {
      status: "ready",
      currentAdminId: ctx.currentAdminId,
      reports: sanitizeAdminReportsPayload(upstream.data),
      initialStatus: filters.status,
    };
  }

  return mapAdminUpstreamFailure(
    upstream,
    "Gagal memuat antrean laporan komunitas dari server.",
  );
}
