import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import { noStoreJson, relayUpstreamJson } from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";
import {
  evaluatorContentFeedbacksQuerySchema,
  sanitizeEvaluatorFeedbacksPayload,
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
  const parsed = evaluatorContentFeedbacksQuerySchema.safeParse({
    status: sp.get("status")?.trim() || undefined,
    game_id: sp.get("game_id")?.trim() || undefined,
    search: sp.get("search")?.trim() || undefined,
    page: sp.get("page")?.trim() || undefined,
    per_page: sp.get("per_page")?.trim() || undefined,
  });
  if (!parsed.success) {
    return noStoreJson(
      {
        message: "Parameter filter masukan konten tidak valid.",
        errors: parsed.error.flatten().fieldErrors,
      },
      422,
    );
  }

  const query = new URLSearchParams();
  query.set("status", parsed.data.status);
  if (parsed.data.game_id) {
    query.set("game_id", String(parsed.data.game_id));
  }
  if (parsed.data.search) {
    query.set("search", parsed.data.search);
  }
  query.set("page", String(parsed.data.page));
  query.set("per_page", String(parsed.data.per_page));

  const upstream = await callLaravelApi<Record<string, unknown>>(
    `/api/v1/evaluator/content-feedbacks?${query.toString()}`,
    {
      method: "GET",
      token,
    },
  );

  if (!upstream.ok || !upstream.data) {
    return relayUpstreamJson(request, upstream, {
      clearCookieOnAuthError: "session_only",
    });
  }

  return noStoreJson(sanitizeEvaluatorFeedbacksPayload(upstream.data), 200);
}
