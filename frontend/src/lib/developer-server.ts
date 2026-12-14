import { cookies } from "next/headers";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import { isSessionInvalidationCode } from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";
import { getCurrentUserSession } from "@/lib/session";
import type {
  AdminDeveloperQueueResponse,
  DeveloperProfile,
} from "@/lib/validators/developer";

export type SessionInvalidReason = "expired" | "suspended" | "unverified";

export type DeveloperRegistrationInitialState =
  | { status: "ready"; profile: DeveloperProfile }
  | { status: "not_found" }
  | { status: "archived"; message: string }
  | { status: "error"; message: string };

export type DeveloperRegistrationPageResult =
  | { status: "unauthenticated" }
  | { status: "invalid"; reason: SessionInvalidReason }
  | {
      status: "ok";
      defaultContactEmail: string;
      initialState: DeveloperRegistrationInitialState;
    };

export type AdminDeveloperQueuePageResult =
  | { status: "unauthenticated" }
  | { status: "invalid"; reason: SessionInvalidReason }
  | { status: "forbidden" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      currentAdminId: number;
      queue: AdminDeveloperQueueResponse;
    };

interface UpstreamDeveloperProfilePayload {
  message?: string;
  code?: string;
  data?: DeveloperProfile;
}

interface UpstreamAdminQueuePayload extends AdminDeveloperQueueResponse {
  message?: string;
  code?: string;
}

function mapInvalidAccountReason(code?: string): SessionInvalidReason {
  return code === "ACCOUNT_SUSPENDED" ? "suspended" : "unverified";
}

/**
 * Prefetches the authenticated user's developer studio registration state inside a Server Component Suspense boundary.
 */
export async function fetchDeveloperRegistrationPageState(): Promise<DeveloperRegistrationPageResult> {
  const session = await getCurrentUserSession();

  if (session.status === "unauthenticated") {
    return { status: "unauthenticated" };
  }

  if (session.status === "invalid") {
    return { status: "invalid", reason: session.reason };
  }

  if (session.status === "error") {
    return {
      status: "ok",
      defaultContactEmail: "",
      initialState: {
        status: "error",
        message: "Gagal memuat sesi pengguna. Silakan coba muat ulang halaman.",
      },
    };
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token) {
    return { status: "unauthenticated" };
  }

  const upstream = await callLaravelApi<UpstreamDeveloperProfilePayload>(
    "/api/v1/developer/profile",
    { method: "GET", token },
  );

  if (upstream.ok && upstream.data?.data) {
    return {
      status: "ok",
      defaultContactEmail: session.user.email,
      initialState: { status: "ready", profile: upstream.data.data },
    };
  }

  if (upstream.status === 401) {
    return { status: "invalid", reason: "expired" };
  }

  if (upstream.status === 403) {
    if (isSessionInvalidationCode(upstream.data?.code)) {
      return {
        status: "invalid",
        reason: mapInvalidAccountReason(upstream.data?.code),
      };
    }

    return {
      status: "ok",
      defaultContactEmail: session.user.email,
      initialState: {
        status: "error",
        message:
          upstream.data?.message ??
          "Akses ke profil studio developer ditolak sementara.",
      },
    };
  }

  if (upstream.status === 404) {
    return {
      status: "ok",
      defaultContactEmail: session.user.email,
      initialState: { status: "not_found" },
    };
  }

  if (
    upstream.status === 409 &&
    upstream.data?.code === "DEVELOPER_PROFILE_ARCHIVED"
  ) {
    return {
      status: "ok",
      defaultContactEmail: session.user.email,
      initialState: {
        status: "archived",
        message:
          upstream.data.message ??
          "Profil developer Anda sedang diarsipkan. Hubungi Administrator untuk pemulihan.",
      },
    };
  }

  return {
    status: "ok",
    defaultContactEmail: session.user.email,
    initialState: {
      status: "error",
      message:
        upstream.data?.message ??
        "Gagal memuat status profil studio developer dari backend.",
    },
  };
}

/**
 * Enforces server-side admin RBAC guard before prefetching the pending developer verification queue.
 */
export async function fetchAdminDeveloperQueuePageState(): Promise<AdminDeveloperQueuePageResult> {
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

  const upstream = await callLaravelApi<UpstreamAdminQueuePayload>(
    "/api/v1/admin/developers?verification_status=pending",
    { method: "GET", token },
  );

  if (upstream.ok && Array.isArray(upstream.data?.data) && upstream.data?.meta) {
    return {
      status: "ready",
      currentAdminId: session.user.id,
      queue: {
        data: upstream.data.data,
        links: upstream.data.links,
        meta: upstream.data.meta,
      },
    };
  }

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
    message:
      upstream.data?.message ??
      "Gagal memuat antrean verifikasi studio developer dari server.",
  };
}
