import { NextRequest } from "next/server";
import { noStoreJson, relayUpstreamJson } from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";
import {
  isValidPublicGameSlug,
  PUBLIC_REVIEW_SORT_OPTIONS,
  sanitizePublicReviewsPayload,
  type PublicReviewSortOption,
} from "@/lib/validators/public-catalog";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug: rawSlug } = await context.params;
  const slug = rawSlug.trim().toLowerCase();

  if (!isValidPublicGameSlug(slug)) {
    return noStoreJson(
      {
        message: "Public game not found.",
        code: "PUBLIC_GAME_NOT_FOUND",
      },
      404,
    );
  }

  const sp = request.nextUrl.searchParams;
  const rawPage = Number(sp.get("page") ?? "1");
  const page = Number.isSafeInteger(rawPage) && rawPage >= 1 ? rawPage : 1;

  const rawPerPage = Number(sp.get("per_page") ?? "10");
  const perPage =
    Number.isSafeInteger(rawPerPage) && rawPerPage >= 1
      ? Math.min(20, rawPerPage)
      : 10;

  const rawSort = (sp.get("sort") ?? "latest").trim().toLowerCase();
  const sort: PublicReviewSortOption = (
    PUBLIC_REVIEW_SORT_OPTIONS as readonly string[]
  ).includes(rawSort)
    ? (rawSort as PublicReviewSortOption)
    : "latest";

  const hasReviewRaw = sp.get("has_review");
  const hasReview = hasReviewRaw === "true" || hasReviewRaw === "1";

  const query = new URLSearchParams();
  query.set("page", String(page));
  query.set("per_page", String(perPage));
  query.set("sort", sort);
  if (hasReview) {
    query.set("has_review", "1");
  }

  const upstream = await callLaravelApi<Record<string, unknown>>(
    `/api/v1/public/games/${encodeURIComponent(slug)}/reviews?${query.toString()}`,
    { method: "GET" },
  );

  if (!upstream.ok) {
    return relayUpstreamJson(request, upstream);
  }

  return noStoreJson(sanitizePublicReviewsPayload(upstream.data), 200);
}
