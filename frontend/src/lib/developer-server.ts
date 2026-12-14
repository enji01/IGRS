import { cookies } from "next/headers";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import { isSessionInvalidationCode } from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";
import { getCurrentUserSession } from "@/lib/session";
import type {
  AdminDeveloperQueueResponse,
  DeveloperProfile,
} from "@/lib/validators/developer";
import type {
  DeveloperDashboardData,
  SubmissionTrackerData,
} from "@/lib/validators/notification";
import {
  rewriteSubmissionAssetUrls,
  type DeveloperGameDetail,
  type DeveloperGamesResponse,
  type SubmissionDetail,
  type TaxonomiesData,
} from "@/lib/validators/submission";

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

export type DeveloperGamesPageResult =
  | { status: "unauthenticated" }
  | { status: "invalid"; reason: SessionInvalidReason }
  | { status: "no_profile" }
  | { status: "archived"; message: string }
  | { status: "error"; message: string }
  | {
      status: "ready";
      profileStatus: DeveloperProfile["verification_status"];
      games: DeveloperGamesResponse;
    };

export type DeveloperGameDetailPageResult =
  | { status: "unauthenticated" }
  | { status: "invalid"; reason: SessionInvalidReason }
  | { status: "no_profile" }
  | { status: "archived"; message: string }
  | { status: "forbidden"; message: string }
  | { status: "not_found" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      game: DeveloperGameDetail;
      isVerifiedDeveloper: boolean;
      studioStatus: DeveloperProfile["verification_status"];
    };

export type SubmissionNewPageResult =
  | { status: "unauthenticated" }
  | { status: "invalid"; reason: SessionInvalidReason }
  | { status: "no_profile" }
  | { status: "archived"; message: string }
  | { status: "error"; message: string }
  | {
      status: "ready";
      profileStatus: DeveloperProfile["verification_status"];
      taxonomies: TaxonomiesData;
    };

export type SubmissionWizardPageResult =
  | { status: "unauthenticated" }
  | { status: "invalid"; reason: SessionInvalidReason }
  | { status: "forbidden"; message: string }
  | { status: "not_found" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      submission: SubmissionDetail;
      taxonomies: TaxonomiesData;
      isVerifiedDeveloper: boolean;
      studioStatus: DeveloperProfile["verification_status"] | "none";
    };

/**
 * Resolves authenticated user + registered developer studio guard via /developer/profile (C3).
 */
async function resolveDeveloperAccessContext() {
  const session = await getCurrentUserSession();

  if (session.status === "unauthenticated") {
    return { status: "unauthenticated" as const };
  }
  if (session.status === "invalid") {
    return { status: "invalid" as const, reason: session.reason };
  }
  if (session.status === "error") {
    return {
      status: "error" as const,
      message: "Gagal memuat sesi pengguna. Silakan coba muat ulang halaman.",
    };
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token) {
    return { status: "unauthenticated" as const };
  }

  const profileRes = await callLaravelApi<UpstreamDeveloperProfilePayload>(
    "/api/v1/developer/profile",
    { method: "GET", token },
  );

  if (profileRes.ok && profileRes.data?.data) {
    return {
      status: "ok" as const,
      token,
      user: session.user,
      profile: profileRes.data.data,
    };
  }

  if (profileRes.status === 401) {
    return { status: "invalid" as const, reason: "expired" as const };
  }
  if (profileRes.status === 403 && isSessionInvalidationCode(profileRes.data?.code)) {
    return {
      status: "invalid" as const,
      reason: mapInvalidAccountReason(profileRes.data?.code),
    };
  }
  if (profileRes.status === 404) {
    return { status: "no_profile" as const };
  }
  if (
    profileRes.status === 409 &&
    profileRes.data?.code === "DEVELOPER_PROFILE_ARCHIVED"
  ) {
    return {
      status: "archived" as const,
      message:
        profileRes.data.message ??
        "Profil studio developer Anda sedang diarsipkan.",
    };
  }

  return {
    status: "error" as const,
    message:
      profileRes.data?.message ??
      "Gagal memverifikasi status profil studio developer.",
  };
}

export async function fetchDeveloperGamesPageState(params: {
  status?: string;
  page?: number;
} = {}): Promise<DeveloperGamesPageResult> {
  const ctx = await resolveDeveloperAccessContext();
  if (ctx.status !== "ok") {
    return ctx;
  }

  const query = new URLSearchParams();
  if (params.status && params.status !== "all") {
    query.set("status", params.status);
  }
  if (params.page && params.page > 1) {
    query.set("page", String(params.page));
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";

  const upstream = await callLaravelApi<
    DeveloperGamesResponse & { message?: string; code?: string }
  >(`/api/v1/developer/games${suffix}`, { method: "GET", token: ctx.token });

  if (upstream.ok && Array.isArray(upstream.data?.data) && upstream.data?.meta) {
    return {
      status: "ready",
      profileStatus: ctx.profile.verification_status,
      games: {
        data: upstream.data.data,
        links: upstream.data.links,
        meta: upstream.data.meta,
      },
    };
  }

  if (upstream.status === 401) {
    return { status: "invalid", reason: "expired" };
  }
  if (upstream.status === 403 && isSessionInvalidationCode(upstream.data?.code)) {
    return {
      status: "invalid",
      reason: mapInvalidAccountReason(upstream.data?.code),
    };
  }

  return {
    status: "error",
    message:
      upstream.data?.message ?? "Gagal memuat daftar pengajuan game studio Anda.",
  };
}

export async function fetchSubmissionNewPageState(): Promise<SubmissionNewPageResult> {
  const ctx = await resolveDeveloperAccessContext();
  if (ctx.status !== "ok") {
    return ctx;
  }

  const upstream = await callLaravelApi<{
    message?: string;
    code?: string;
    data?: TaxonomiesData;
  }>("/api/v1/developer/taxonomies", { method: "GET", token: ctx.token });

  if (upstream.ok && upstream.data?.data) {
    return {
      status: "ready",
      profileStatus: ctx.profile.verification_status,
      taxonomies: upstream.data.data,
    };
  }

  if (upstream.status === 401) {
    return { status: "invalid", reason: "expired" };
  }
  if (upstream.status === 403 && isSessionInvalidationCode(upstream.data?.code)) {
    return {
      status: "invalid",
      reason: mapInvalidAccountReason(upstream.data?.code),
    };
  }

  return {
    status: "error",
    message:
      upstream.data?.message ?? "Gagal memuat data taksonomi IGRS dari server.",
  };
}

export async function fetchSubmissionWizardState(
  submissionId: string,
): Promise<SubmissionWizardPageResult> {
  if (!/^\d+$/.test(submissionId)) {
    return { status: "not_found" };
  }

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
      message: "Gagal memuat sesi pengguna. Silakan coba muat ulang halaman.",
    };
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token) {
    return { status: "unauthenticated" };
  }

  const [submissionRes, taxonomiesRes, profileRes] = await Promise.all([
    callLaravelApi<{ message?: string; code?: string; data?: SubmissionDetail }>(
      `/api/v1/developer/submissions/${submissionId}`,
      { method: "GET", token },
    ),
    callLaravelApi<{ message?: string; code?: string; data?: TaxonomiesData }>(
      "/api/v1/developer/taxonomies",
      { method: "GET", token },
    ),
    callLaravelApi<UpstreamDeveloperProfilePayload>(
      "/api/v1/developer/profile",
      { method: "GET", token },
    ),
  ]);

  if (
    submissionRes.status === 401 ||
    taxonomiesRes.status === 401 ||
    profileRes.status === 401
  ) {
    return { status: "invalid", reason: "expired" };
  }

  if (submissionRes.status === 403) {
    if (isSessionInvalidationCode(submissionRes.data?.code)) {
      return {
        status: "invalid",
        reason: mapInvalidAccountReason(submissionRes.data?.code),
      };
    }
    return {
      status: "forbidden",
      message:
        submissionRes.data?.message ??
        "Anda tidak memiliki izin untuk mengakses pengajuan ini.",
    };
  }

  if (
    profileRes.status === 403 &&
    isSessionInvalidationCode(profileRes.data?.code)
  ) {
    return {
      status: "invalid",
      reason: mapInvalidAccountReason(profileRes.data?.code),
    };
  }

  if (submissionRes.status === 404) {
    return { status: "not_found" };
  }

  if (
    !submissionRes.ok ||
    !submissionRes.data?.data ||
    !taxonomiesRes.ok ||
    !taxonomiesRes.data?.data
  ) {
    return {
      status: "error",
      message:
        submissionRes.data?.message ??
        taxonomiesRes.data?.message ??
        "Gagal memuat detail pengajuan game dari server.",
    };
  }

  if (!profileRes.ok && profileRes.status !== 404) {
    return {
      status: "error",
      message:
        profileRes.data?.message ??
        "Gagal memverifikasi status profil studio developer.",
    };
  }

  const profile = profileRes.ok ? profileRes.data?.data : null;
  const hasDeveloperRole = (session.user.roles ?? []).some(
    (role) => role.slug.toLowerCase() === "developer",
  );
  const studioStatus =
    profile?.verification_status ??
    session.user.developer_profile?.verification_status ??
    "none";

  return {
    status: "ready",
    submission: rewriteSubmissionAssetUrls(submissionRes.data.data),
    taxonomies: taxonomiesRes.data.data,
    isVerifiedDeveloper: studioStatus === "verified" && hasDeveloperRole,
    studioStatus,
  };
}

/**
 * Fetches full version history and release status for a developer-owned game inside a Suspense boundary.
 */
export async function fetchDeveloperGameDetailPageState(
  gameId: string,
): Promise<DeveloperGameDetailPageResult> {
  if (!/^\d+$/.test(gameId)) {
    return { status: "not_found" };
  }

  const ctx = await resolveDeveloperAccessContext();
  if (ctx.status !== "ok") {
    return ctx;
  }

  const upstream = await callLaravelApi<{
    message?: string;
    code?: string;
    data?: DeveloperGameDetail;
  }>(`/api/v1/developer/games/${gameId}`, {
    method: "GET",
    token: ctx.token,
  });

  if (upstream.ok && upstream.data?.data) {
    const hasDeveloperRole = (ctx.user.roles ?? []).some(
      (role) => role.slug.toLowerCase() === "developer",
    );
    return {
      status: "ready",
      game: upstream.data.data,
      isVerifiedDeveloper:
        ctx.profile.verification_status === "verified" && hasDeveloperRole,
      studioStatus: ctx.profile.verification_status,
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
      status: "forbidden",
      message:
        upstream.data?.message ??
        "Anda tidak memiliki izin untuk mengakses game ini.",
    };
  }

  if (upstream.status === 404) {
    return { status: "not_found" };
  }

  return {
    status: "error",
    message:
      upstream.data?.message ?? "Gagal memuat detail versi game dari server.",
  };
}

export type DeveloperHubPageResult =
  | { status: "unauthenticated" }
  | { status: "invalid"; reason: SessionInvalidReason }
  | { status: "error"; message: string }
  | { status: "ready"; dashboard: DeveloperDashboardData };

export type SubmissionTrackerPageResult =
  | { status: "unauthenticated" }
  | { status: "invalid"; reason: SessionInvalidReason }
  | { status: "forbidden"; message: string }
  | { status: "not_found" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      tracker: SubmissionTrackerData;
      isVerifiedDeveloper: boolean;
    };

/**
 * Fetches Developer Studio Hub summary, KPI counts, and recent submissions inside a Suspense boundary.
 */
export async function fetchDeveloperDashboardPageState(): Promise<DeveloperHubPageResult> {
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
      message: "Gagal memuat sesi pengguna. Silakan coba muat ulang halaman.",
    };
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token) {
    return { status: "unauthenticated" };
  }

  const upstream = await callLaravelApi<{
    message?: string;
    code?: string;
    data?: DeveloperDashboardData;
  }>("/api/v1/developer/dashboard", {
    method: "GET",
    token,
  });

  if (upstream.ok && upstream.data?.data) {
    return {
      status: "ready",
      dashboard: upstream.data.data,
    };
  }

  if (upstream.status === 401) {
    return { status: "invalid", reason: "expired" };
  }

  if (upstream.status === 403 && isSessionInvalidationCode(upstream.data?.code)) {
    return {
      status: "invalid",
      reason: mapInvalidAccountReason(upstream.data?.code),
    };
  }

  return {
    status: "error",
    message:
      upstream.data?.message ??
      "Gagal memuat ringkasan Developer Studio Hub dari server.",
  };
}

/**
 * Fetches full Developer Submission Tracker payload with private asset URLs rewritten to /api/assets/[id].
 */
export async function fetchDeveloperSubmissionTrackerState(
  submissionId: string,
): Promise<SubmissionTrackerPageResult> {
  if (!/^\d+$/.test(submissionId)) {
    return { status: "not_found" };
  }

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
      message: "Gagal memuat sesi pengguna. Silakan coba muat ulang halaman.",
    };
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token) {
    return { status: "unauthenticated" };
  }

  const upstream = await callLaravelApi<{
    message?: string;
    code?: string;
    data?: SubmissionTrackerData;
  }>(`/api/v1/developer/submissions/${submissionId}/tracker`, {
    method: "GET",
    token,
  });

  if (upstream.ok && upstream.data?.data) {
    const hasDeveloperRole = (session.user.roles ?? []).some(
      (role) => role.slug.toLowerCase() === "developer",
    );
    const isVerifiedDeveloper =
      hasDeveloperRole &&
      session.user.developer_profile?.verification_status === "verified";

    return {
      status: "ready",
      tracker: {
        ...upstream.data.data,
        submission: rewriteSubmissionAssetUrls(upstream.data.data.submission),
      },
      isVerifiedDeveloper,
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
      status: "forbidden",
      message:
        upstream.data?.message ??
        "Anda tidak memiliki izin untuk melacak pengajuan ini.",
    };
  }

  if (upstream.status === 404) {
    return { status: "not_found" };
  }

  return {
    status: "error",
    message:
      upstream.data?.message ??
      "Gagal memuat pelacak pengajuan dari server.",
  };
}
