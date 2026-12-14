import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import { noStoreJson, relayUpstreamJson } from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";
import {
  evaluatorQueueQuerySchema,
  type EvaluatorQueueResponse,
} from "@/lib/validators/evaluator";

export async function GET(request: NextRequest) {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token) {
    return noStoreJson(
      { message: "Unauthenticated.", code: "UNAUTHENTICATED" },
      401,
    );
  }

  const params = request.nextUrl.searchParams;
  const rawStatus = params.get("status")?.trim();
  const rawSearch = params.get("search")?.trim();
  const rawPage = params.get("page")?.trim();
  const rawPerPage = params.get("per_page")?.trim();
  const candidate = {
    status: rawStatus ? rawStatus : undefined,
    search: rawSearch ? rawSearch : undefined,
    page: rawPage ? rawPage : undefined,
    per_page: rawPerPage ? rawPerPage : undefined,
  };

  const parsed = evaluatorQueueQuerySchema.safeParse(candidate);
  if (!parsed.success) {
    return noStoreJson(
      {
        message: "Parameter filter antrean tidak valid.",
        errors: parsed.error.flatten().fieldErrors,
      },
      422,
    );
  }

  const forwardParams = new URLSearchParams();
  if (parsed.data.status) {
    forwardParams.set("status", parsed.data.status);
  }
  if (parsed.data.search) {
    forwardParams.set("search", parsed.data.search);
  }
  if (parsed.data.page) {
    forwardParams.set("page", String(parsed.data.page));
  }
  if (parsed.data.per_page) {
    forwardParams.set("per_page", String(parsed.data.per_page));
  }

  const qs = forwardParams.toString();
  const upstream = await callLaravelApi<EvaluatorQueueResponse>(
    `/api/v1/evaluator/queue${qs ? `?${qs}` : ""}`,
    {
      method: "GET",
      token,
    },
  );

  if (upstream.ok && upstream.data) {
    const { data, meta } = upstream.data;
    return noStoreJson(
      {
        data,
        links: { first: null, last: null, prev: null, next: null },
        meta: {
          current_page: meta?.current_page ?? 1,
          last_page: meta?.last_page ?? 1,
          per_page: meta?.per_page ?? 15,
          total: meta?.total ?? data.length,
        },
      },
      upstream.status,
    );
  }

  return relayUpstreamJson(request, upstream, {
    clearCookieOnAuthError: "session_only",
  });
}
