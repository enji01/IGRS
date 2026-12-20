import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import { noStoreJson, relayUpstreamJson } from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";
import {
  isValidPublicGameSlug,
  sanitizeCommunityRatingItem,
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

  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token) {
    return noStoreJson(
      { message: "Unauthenticated.", code: "UNAUTHENTICATED" },
      401,
    );
  }

  const upstream = await callLaravelApi<{
    message?: string;
    data?: {
      can_rate?: boolean;
      conflict_code?: string | null;
      conflict_reason?: string | null;
      rating?: unknown;
    };
  }>(`/api/v1/games/${encodeURIComponent(slug)}/community-rating/me`, {
    method: "GET",
    token,
  });

  if (!upstream.ok) {
    return relayUpstreamJson(request, upstream, {
      clearCookieOnAuthError: "session_only",
    });
  }

  const payload = upstream.data?.data;
  return noStoreJson(
    {
      message:
        upstream.data?.message ??
        "Community rating eligibility retrieved successfully.",
      data: {
        can_rate: Boolean(payload?.can_rate),
        conflict_code:
          typeof payload?.conflict_code === "string"
            ? payload.conflict_code
            : null,
        conflict_reason:
          typeof payload?.conflict_reason === "string"
            ? payload.conflict_reason
            : null,
        rating: sanitizeCommunityRatingItem(payload?.rating),
      },
    },
    200,
  );
}
