import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import {
  AUTH_COOKIE_NAME,
  applyNoStoreHeaders,
  buildExpiredCookieOptions,
  getRequestOrigin,
  isHttpsRequest,
} from "@/lib/auth-cookie";
import { callLaravelApi } from "@/lib/laravel-client";
import { sanitizeRedirectPath } from "@/lib/redirect";

const ALLOWED_REASONS = new Set(["expired", "suspended", "unverified"]);

export async function GET(request: NextRequest) {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  const requestOrigin = getRequestOrigin(request);

  if (token) {
    const upstream = await callLaravelApi("/api/v1/auth/me", {
      method: "GET",
      token,
    });

    // D1-A: Protect active or rate-limited/transient sessions from forced-logout via GET.
    if (upstream.status !== 401 && upstream.status !== 403) {
      const response = NextResponse.redirect(
        new URL("/dashboard", requestOrigin),
        307,
      );
      applyNoStoreHeaders(response.headers);
      return response;
    }
  }

  const safeRedirect = sanitizeRedirectPath(
    request.nextUrl.searchParams.get("redirect"),
  );
  const rawReason = request.nextUrl.searchParams.get("reason");

  const loginUrl = new URL("/login", requestOrigin);
  loginUrl.searchParams.set("redirect", safeRedirect);
  if (rawReason && ALLOWED_REASONS.has(rawReason)) {
    loginUrl.searchParams.set("reason", rawReason);
  }

  const response = NextResponse.redirect(loginUrl, 307);
  applyNoStoreHeaders(response.headers);
  response.cookies.set(
    AUTH_COOKIE_NAME,
    "",
    buildExpiredCookieOptions(isHttpsRequest(request)),
  );

  return response;
}
