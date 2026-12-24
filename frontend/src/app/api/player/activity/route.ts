import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import { noStoreJson, relayUpstreamJson } from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";
import {
  playerActivityQuerySchema,
  sanitizePlayerActivityPayload,
} from "@/lib/validators/community-feedback";

export async function GET(request: NextRequest) {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token) {
    return noStoreJson(
      { message: "Unauthenticated.", code: "UNAUTHENTICATED" },
      401,
    );
  }

  const sp = request.nextUrl.searchParams;
  const parsed = playerActivityQuerySchema.safeParse({
    tab: sp.get("tab")?.trim() || undefined,
    page: sp.get("page")?.trim() || undefined,
    per_page: sp.get("per_page")?.trim() || undefined,
  });
  if (!parsed.success) {
    return noStoreJson(
      {
        message: "Parameter aktivitas pemain tidak valid.",
        errors: parsed.error.flatten().fieldErrors,
      },
      422,
    );
  }

  const query = new URLSearchParams();
  query.set("tab", parsed.data.tab);
  query.set("page", String(parsed.data.page));
  query.set("per_page", String(parsed.data.per_page));

  const upstream = await callLaravelApi<{
    message?: string;
    data?: unknown;
  }>(`/api/v1/player/activity?${query.toString()}`, {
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
      message: upstream.data.message ?? "Player activity retrieved.",
      data: sanitizePlayerActivityPayload(upstream.data.data),
    },
    200,
  );
}
