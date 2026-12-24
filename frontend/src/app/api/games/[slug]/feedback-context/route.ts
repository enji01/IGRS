import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import { noStoreJson, relayUpstreamJson } from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";
import { sanitizeFeedbackContextPayload } from "@/lib/validators/community-feedback";
import { isValidPublicGameSlug } from "@/lib/validators/public-catalog";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug: rawSlug } = await context.params;
  const slug = rawSlug.trim().toLowerCase();

  if (!isValidPublicGameSlug(slug)) {
    return noStoreJson(
      { message: "Public game not found.", code: "PUBLIC_GAME_NOT_FOUND" },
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
    data?: unknown;
  }>(`/api/v1/games/${encodeURIComponent(slug)}/feedback-context`, {
    method: "GET",
    token,
  });

  if (!upstream.ok || !upstream.data?.data) {
    return relayUpstreamJson(request, upstream, {
      clearCookieOnAuthError: "session_only",
    });
  }

  return noStoreJson(
    {
      message: upstream.data.message ?? "Feedback context loaded.",
      data: sanitizeFeedbackContextPayload(upstream.data.data),
    },
    200,
  );
}
