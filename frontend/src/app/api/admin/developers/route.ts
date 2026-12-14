import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import { noStoreJson, relayUpstreamJson } from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";
import { adminDeveloperQueueQuerySchema } from "@/lib/validators/developer";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const parsedQuery = adminDeveloperQueueQuerySchema.safeParse({
    verification_status: searchParams.get("verification_status"),
    search: searchParams.get("search"),
    per_page: searchParams.get("per_page"),
    page: searchParams.get("page"),
  });

  if (!parsedQuery.success) {
    return noStoreJson(
      {
        message: "Parameter query antrean tidak valid.",
        errors: parsedQuery.error.flatten().fieldErrors,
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

  const upstreamQuery = new URLSearchParams();
  if (parsedQuery.data.verification_status !== undefined) {
    upstreamQuery.set(
      "verification_status",
      parsedQuery.data.verification_status,
    );
  }
  if (parsedQuery.data.search !== undefined) {
    upstreamQuery.set("search", parsedQuery.data.search);
  }
  if (parsedQuery.data.per_page !== undefined) {
    upstreamQuery.set("per_page", String(parsedQuery.data.per_page));
  }
  if (parsedQuery.data.page !== undefined) {
    upstreamQuery.set("page", String(parsedQuery.data.page));
  }

  const queryString = upstreamQuery.toString();
  const upstreamPath = queryString
    ? `/api/v1/admin/developers?${queryString}`
    : "/api/v1/admin/developers";

  const upstream = await callLaravelApi(upstreamPath, {
    method: "GET",
    token,
  });

  return relayUpstreamJson(request, upstream, {
    clearCookieOnAuthError: "session_only",
  });
}
