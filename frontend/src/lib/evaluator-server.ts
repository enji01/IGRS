import { cookies } from "next/headers";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import { isSessionInvalidationCode } from "@/lib/bff-security";
import type { SessionInvalidReason } from "@/lib/developer-server";
import { callLaravelApi } from "@/lib/laravel-client";
import { getCurrentUserSession } from "@/lib/session";
import {
  evaluatorContentFeedbacksQuerySchema,
  sanitizeEvaluatorFeedbacksPayload,
  type EvaluatorContentFeedbacksResponse,
} from "@/lib/validators/community-feedback";
import {
  normalizeQueueSearchParams,
  type EvaluatorQueueFilters,
  type EvaluatorQueueResponse,
  type EvaluatorWorkbenchBundle,
} from "@/lib/validators/evaluator";
import { rewriteSubmissionAssetUrls } from "@/lib/validators/submission";

export type EvaluatorQueuePageResult =
  | { status: "unauthenticated" }
  | { status: "invalid"; reason: SessionInvalidReason }
  | { status: "forbidden"; message?: string }
  | { status: "error"; message: string }
  | {
      status: "ready";
      currentUserId: number;
      filters: EvaluatorQueueFilters;
      queue: EvaluatorQueueResponse;
    };

export type EvaluatorWorkbenchPageResult =
  | { status: "unauthenticated" }
  | { status: "invalid"; reason: SessionInvalidReason }
  | { status: "forbidden"; code?: string; message: string }
  | { status: "not_found"; message: string }
  | { status: "error"; message: string }
  | {
      status: "ready";
      currentUserId: number;
      bundle: EvaluatorWorkbenchBundle;
    };

function mapInvalidAccountReason(code?: string): SessionInvalidReason {
  return code === "ACCOUNT_SUSPENDED" ? "suspended" : "unverified";
}

function userHasEvaluatorRole(
  roles: Array<{ slug: string }> | undefined,
): boolean {
  return (roles ?? []).some(
    (role) => role.slug.toLowerCase() === "evaluator",
  );
}

/**
 * Prefetches Evaluator queue state strictly inside a Suspense boundary (`cacheComponents: true`).
 */
export async function fetchEvaluatorQueuePageState(
  rawSearchParams: Record<string, string | string[] | undefined>,
): Promise<EvaluatorQueuePageResult> {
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
      message: "Gagal memuat sesi pengguna. Silakan muat ulang halaman.",
    };
  }

  if (!userHasEvaluatorRole(session.user.roles)) {
    return {
      status: "forbidden",
      message:
        "Halaman antrean evaluasi hanya dapat diakses oleh pengguna dengan peran Evaluator.",
    };
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token) {
    return { status: "unauthenticated" };
  }

  const filters = normalizeQueueSearchParams(rawSearchParams);
  const query = new URLSearchParams();
  query.set("status", filters.status);
  if (filters.search) {
    query.set("search", filters.search);
  }
  query.set("page", String(filters.page));
  query.set("per_page", String(filters.per_page));

  const upstream = await callLaravelApi<
    EvaluatorQueueResponse & { message?: string; code?: string }
  >(`/api/v1/evaluator/queue?${query.toString()}`, {
    method: "GET",
    token,
  });

  if (!upstream.ok) {
    if (upstream.status === 401) {
      return { status: "unauthenticated" };
    }
    if (
      upstream.status === 403 &&
      isSessionInvalidationCode(upstream.data?.code)
    ) {
      return {
        status: "invalid",
        reason: mapInvalidAccountReason(upstream.data?.code),
      };
    }
    if (upstream.status === 403) {
      return {
        status: "forbidden",
        message:
          upstream.data?.message ??
          "Anda tidak memiliki otorisasi untuk mengakses antrean Evaluator.",
      };
    }

    return {
      status: "error",
      message:
        upstream.data?.message ??
        "Gagal memuat antrean pengajuan Evaluator dari server.",
    };
  }

  const queue: EvaluatorQueueResponse = {
    data: Array.isArray(upstream.data?.data) ? upstream.data.data : [],
    links: upstream.data?.links ?? {
      first: null,
      last: null,
      prev: null,
      next: null,
    },
    meta: upstream.data?.meta ?? {
      current_page: 1,
      last_page: 1,
      per_page: filters.per_page,
      total: 0,
    },
  };

  return {
    status: "ready",
    currentUserId: session.user.id,
    filters,
    queue,
  };
}

/**
 * Prefetches full Split-Screen Workbench bundle with `/api/assets/[id]` proxy URLs inside Suspense.
 */
export async function fetchEvaluatorWorkbenchState(
  rawId: string,
): Promise<EvaluatorWorkbenchPageResult> {
  if (!/^\d+$/.test(rawId)) {
    return {
      status: "not_found",
      message: "Nomor pengajuan evaluasi tidak valid.",
    };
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
      message: "Gagal memuat sesi pengguna. Silakan muat ulang halaman.",
    };
  }

  if (!userHasEvaluatorRole(session.user.roles)) {
    return {
      status: "forbidden",
      code: "EVALUATOR_ROLE_REQUIRED",
      message:
        "Halaman meja kerja evaluasi hanya dapat diakses oleh pengguna dengan peran Evaluator.",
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
    data?: EvaluatorWorkbenchBundle;
  }>(`/api/v1/evaluator/reviews/${rawId}`, {
    method: "GET",
    token,
  });

  if (!upstream.ok || !upstream.data?.data) {
    if (upstream.status === 401) {
      return { status: "unauthenticated" };
    }
    if (
      upstream.status === 403 &&
      isSessionInvalidationCode(upstream.data?.code)
    ) {
      return {
        status: "invalid",
        reason: mapInvalidAccountReason(upstream.data?.code),
      };
    }
    if (upstream.status === 403) {
      return {
        status: "forbidden",
        code: upstream.data?.code,
        message:
          upstream.data?.code === "SELF_EVALUATION_FORBIDDEN"
            ? "Akses ditolak (Conflict of Interest): Evaluator tidak diizinkan meninjau atau menetapkan klasifikasi untuk game milik studio sendiri."
            : upstream.data?.code === "DRAFT_NOT_EVALUABLE"
              ? "Pengajuan masih berstatus Draft dan belum masuk ke antrean evaluasi."
              : upstream.data?.message ??
                "Anda tidak berwenang mengakses pengajuan evaluasi ini.",
      };
    }
    if (upstream.status === 404) {
      return {
        status: "not_found",
        message:
          upstream.data?.message ??
          "Data pengajuan atau game induknya tidak ditemukan.",
      };
    }

    return {
      status: "error",
      message:
        upstream.data?.message ??
        "Gagal memuat data meja kerja evaluasi dari server.",
    };
  }

  const rawBundle = upstream.data.data;

  return {
    status: "ready",
    currentUserId: session.user.id,
      bundle: {
      ...rawBundle,
      submission: rewriteSubmissionAssetUrls(rawBundle.submission),
    },
  };
}

export type EvaluatorFeedbackPageResult =
  | { status: "unauthenticated" }
  | { status: "invalid"; reason: SessionInvalidReason }
  | { status: "forbidden"; message?: string }
  | { status: "error"; message: string }
  | {
      status: "ready";
      currentUserId: number;
      feedbacks: EvaluatorContentFeedbacksResponse;
      initialStatus: string;
    };

export async function fetchEvaluatorContentFeedbacksPageState(
  rawSearchParams: Record<string, string | string[] | undefined>,
): Promise<EvaluatorFeedbackPageResult> {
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
      message: "Gagal memuat sesi pengguna. Silakan muat ulang halaman.",
    };
  }

  if (!userHasEvaluatorRole(session.user.roles)) {
    return {
      status: "forbidden",
      message:
        "Halaman tindak lanjut masukan konten hanya dapat diakses oleh Evaluator terotorisasi.",
    };
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token) {
    return { status: "unauthenticated" };
  }

  const parsedFilters = evaluatorContentFeedbacksQuerySchema.safeParse({
    status: Array.isArray(rawSearchParams.status)
      ? rawSearchParams.status[0]
      : rawSearchParams.status,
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
    : { status: "all" as const, page: 1, per_page: 15, search: undefined };

  const query = new URLSearchParams();
  query.set("status", filters.status);
  if (filters.search) {
    query.set("search", filters.search);
  }
  query.set("page", String(filters.page));
  query.set("per_page", String(filters.per_page));

  const upstream = await callLaravelApi<
    Record<string, unknown> & { message?: string; code?: string }
  >(`/api/v1/evaluator/content-feedbacks?${query.toString()}`, {
    method: "GET",
    token,
  });

  if (!upstream.ok || !upstream.data) {
    if (upstream.status === 401) {
      return { status: "invalid", reason: "expired" };
    }
    if (upstream.status === 403) {
      const code = upstream.data?.code;
      if (isSessionInvalidationCode(code)) {
        return {
          status: "invalid",
          reason: mapInvalidAccountReason(code),
        };
      }
      return {
        status: "forbidden",
        message:
          upstream.data?.message ??
          "Anda tidak memiliki izin Evaluator untuk meninjau masukan konten.",
      };
    }
    return {
      status: "error",
      message:
        upstream.data?.message ??
        "Gagal memuat daftar masukan konten dari server.",
    };
  }

  return {
    status: "ready",
    currentUserId: session.user.id,
    feedbacks: sanitizeEvaluatorFeedbacksPayload(upstream.data),
    initialStatus: filters.status,
  };
}
