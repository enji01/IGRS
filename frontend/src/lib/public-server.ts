import { connection } from "next/server";
import { callLaravelApi } from "@/lib/laravel-client";
import {
  buildCatalogQueryParams,
  parseCatalogSearchParams,
  sanitizePublicCatalogPayload,
  type PublicCatalogFilters,
  type PublicCatalogResponse,
  type PublicRatingGuideData,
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
    message: "Katalog game publik sedang tidak dapat dimuat. Silakan coba lagi beberapa saat.",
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
    message: "Panduan klasifikasi IGRS sedang tidak dapat dimuat. Silakan coba kembali nanti.",
  };
}
