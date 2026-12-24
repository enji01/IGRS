import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import {
  noStoreJson,
  parseJsonBody,
  relayUpstreamJson,
  validateSameOriginMutation,
} from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";
import {
  sanitizeContentFeedbackItem,
  storeContentFeedbackSchema,
} from "@/lib/validators/community-feedback";
import { isValidPublicGameSlug } from "@/lib/validators/public-catalog";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const originError = validateSameOriginMutation(request);
  if (originError) {
    return originError;
  }

  const { slug: rawSlug } = await context.params;
  const slug = rawSlug.trim().toLowerCase();
  if (!isValidPublicGameSlug(slug)) {
    return noStoreJson(
      { message: "Public game not found.", code: "PUBLIC_GAME_NOT_FOUND" },
      404,
    );
  }

  const bodyResult = await parseJsonBody(request);
  if (!bodyResult.ok) {
    return bodyResult.response;
  }

  const parsed = storeContentFeedbackSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return noStoreJson(
      {
        message: "Validation failed.",
        errors: parsed.error.flatten().fieldErrors,
      },
      422,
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
    data?: unknown;
  }>(`/api/v1/games/${encodeURIComponent(slug)}/content-feedback`, {
    method: "POST",
    token,
    body: parsed.data,
  });

  if (!upstream.ok) {
    return relayUpstreamJson(request, upstream, {
      clearCookieOnAuthError: "session_only",
    });
  }

  return noStoreJson(
    {
      message: upstream.data?.message ?? "Content feedback submitted.",
      data: sanitizeContentFeedbackItem(upstream.data?.data),
    },
    upstream.status || 201,
  );
}
