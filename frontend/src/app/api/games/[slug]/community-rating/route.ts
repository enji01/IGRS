import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import {
  noStoreJson,
  relayUpstreamJson,
  validateMutationPayload,
  validateSameOriginMutation,
} from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";
import {
  isValidPublicGameSlug,
  sanitizeCommunityRatingItem,
  sanitizeRatingSummary,
  upsertCommunityRatingSchema,
} from "@/lib/validators/public-catalog";

export async function PUT(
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

  const validated = await validateMutationPayload(
    request,
    upsertCommunityRatingSchema,
  );
  if (!validated.ok) {
    return validated.response;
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
      rating?: unknown;
      summary?: unknown;
    };
  }>(`/api/v1/games/${encodeURIComponent(slug)}/community-rating`, {
    method: "PUT",
    token,
    body: validated.data,
  });

  if (!upstream.ok) {
    return relayUpstreamJson(request, upstream, {
      clearCookieOnAuthError: "session_only",
    });
  }

  return noStoreJson(
    {
      message: upstream.data?.message ?? "Community rating saved successfully.",
      data: {
        rating: sanitizeCommunityRatingItem(upstream.data?.data?.rating),
        summary: sanitizeRatingSummary(upstream.data?.data?.summary),
      },
    },
    200,
  );
}

export async function DELETE(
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

  // DELETE carries no request body; enforce Same-Origin CSRF guard without parseJsonBody.
  const originError = validateSameOriginMutation(request);
  if (originError) {
    return originError;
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
      summary?: unknown;
    };
  }>(`/api/v1/games/${encodeURIComponent(slug)}/community-rating`, {
    method: "DELETE",
    token,
  });

  if (!upstream.ok) {
    return relayUpstreamJson(request, upstream, {
      clearCookieOnAuthError: "session_only",
    });
  }

  return noStoreJson(
    {
      message:
        upstream.data?.message ?? "Community rating removed successfully.",
      data: {
        summary: sanitizeRatingSummary(upstream.data?.data?.summary),
      },
    },
    200,
  );
}
