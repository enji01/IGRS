import { cookies } from "next/headers";
import { connection } from "next/server";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import { callLaravelApi } from "@/lib/laravel-client";
import {
  buildCatalogQueryParams,
  isValidPublicGameSlug,
  parseCatalogSearchParams,
  sanitizeCommunityRatingItem,
  sanitizePublicCatalogPayload,
  sanitizePublicGameDetailPayload,
  sanitizePublicReviewsPayload,
  type CommunityRatingEligibilityState,
  type PublicCatalogFilters,
  type PublicCatalogResponse,
  type PublicGameDetail,
  type PublicRatingGuideData,
  type PublicReviewsResponse,
} from "@/lib/validators/public-catalog";

export type PublicCatalogPageState =
  | {
      status: "ready";
      catalog: PublicCatalogResponse;
      filters: PublicCatalogFilters;
    }
  | { status: "unavailable"; message: string; filters: PublicCatalogFilters };

export type PublicRatingGuidePageState =
  | { status: "ready"; guide: PublicRatingGuideData }
  | { status: "unavailable"; message: string };

export type PublicGameDetailPageState =
  | { status: "not_found" }
  | { status: "unavailable"; message: string }
  | {
      status: "ready";
      game: PublicGameDetail;
      reviews: PublicReviewsResponse;
      ratingState: CommunityRatingEligibilityState;
    };

export async function fetchPublicCatalogState(
  rawSearchParams: Record<string, string | string[] | undefined>,
  defaultPerPage = 12,
): Promise<PublicCatalogPageState> {
  await connection();

  const filters = parseCatalogSearchParams(rawSearchParams);
  const queryParams = buildCatalogQueryParams({
    ...filters,
    per_page: filters.per_page ?? defaultPerPage,
  });
  if (!queryParams.has("per_page")) {
    queryParams.set("per_page", String(defaultPerPage));
  }
  if (!queryParams.has("sort")) {
    queryParams.set("sort", filters.sort);
  }

  const upstream = await callLaravelApi<Record<string, unknown>>(
    `/api/v1/public/games?${queryParams.toString()}`,
    { method: "GET" },
  );

  if (upstream.ok && upstream.data) {
    return {
      status: "ready",
      catalog: sanitizePublicCatalogPayload(upstream.data),
      filters,
    };
  }

  return {
    status: "unavailable",
    message:
      "Katalog game publik sedang tidak dapat dimuat. Silakan coba lagi beberapa saat.",
    filters,
  };
}

export async function fetchPublicRatingGuideState(): Promise<PublicRatingGuidePageState> {
  await connection();

  const upstream = await callLaravelApi<{
    message?: string;
    data?: PublicRatingGuideData;
  }>("/api/v1/public/rating-guide", { method: "GET" });

  if (upstream.ok && upstream.data?.data) {
    return {
      status: "ready",
      guide: upstream.data.data,
    };
  }

  return {
    status: "unavailable",
    message:
      "Panduan klasifikasi IGRS sedang tidak dapat dimuat. Silakan coba kembali nanti.",
  };
}

export async function fetchPublicGameDetailPageState(
  rawSlug: string,
): Promise<PublicGameDetailPageState> {
  await connection();

  const slug = rawSlug.trim().toLowerCase();
  if (!isValidPublicGameSlug(slug)) {
    return { status: "not_found" };
  }

  // Must verify public visibility FIRST before checking auth/COI to maintain anti-oracle invariant.
  const detailUpstream = await callLaravelApi<Record<string, unknown>>(
    `/api/v1/public/games/${encodeURIComponent(slug)}`,
    { method: "GET" },
  );

  if (detailUpstream.status === 404) {
    return { status: "not_found" };
  }

  const sanitizedGame =
    detailUpstream.ok && detailUpstream.data
      ? sanitizePublicGameDetailPayload(detailUpstream.data)
      : null;

  if (!sanitizedGame) {
    return {
      status: "unavailable",
      message:
        "Detail game sedang tidak dapat dimuat. Silakan coba lagi beberapa saat.",
    };
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;

  const [reviewsUpstream, meUpstream] = await Promise.all([
    callLaravelApi<Record<string, unknown>>(
      `/api/v1/public/games/${encodeURIComponent(slug)}/reviews?page=1&per_page=10&sort=latest`,
      { method: "GET" },
    ),
    token
      ? callLaravelApi<{
          data?: {
            can_rate?: boolean;
            conflict_code?: string | null;
            conflict_reason?: string | null;
            rating?: unknown;
          };
        }>(`/api/v1/games/${encodeURIComponent(slug)}/community-rating/me`, {
          method: "GET",
          token,
        })
      : Promise.resolve(null),
  ]);

  const reviews =
    reviewsUpstream.ok && reviewsUpstream.data
      ? sanitizePublicReviewsPayload(reviewsUpstream.data)
      : sanitizePublicReviewsPayload({});

  // Gracefully degrade failed/expired/suspended SSR /me calls on a public route to "guest" without clearing/redirecting.
  let ratingState: CommunityRatingEligibilityState = { status: "guest" };
  if (meUpstream && meUpstream.ok && meUpstream.data?.data) {
    const me = meUpstream.data.data;
    ratingState = {
      status: "resolved",
      canRate: Boolean(me.can_rate),
      conflictCode:
        typeof me.conflict_code === "string" ? me.conflict_code : null,
      conflictReason:
        typeof me.conflict_reason === "string" ? me.conflict_reason : null,
      rating: sanitizeCommunityRatingItem(me.rating),
    };
  }

  return {
    status: "ready",
    game: sanitizedGame,
    reviews,
    ratingState,
  };
}
