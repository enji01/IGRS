import { cookies } from "next/headers";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import { callLaravelApi } from "@/lib/laravel-client";
import type { AuthUser } from "@/lib/validators/auth";

export type SessionLookupResult =
  | { status: "authenticated"; user: AuthUser }
  | { status: "unauthenticated"; user: null }
  | { status: "invalid"; reason: "expired" | "suspended" | "unverified"; user: null }
  | { status: "error"; user: null };

interface MeResponsePayload {
  message?: string;
  code?: string;
  data?: AuthUser;
}

/**
 * Resolves the current authenticated user in Server Components via the HttpOnly BFF cookie.
 */
export async function getCurrentUserSession(): Promise<SessionLookupResult> {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;

  if (!token) {
    return { status: "unauthenticated", user: null };
  }

  const upstream = await callLaravelApi<MeResponsePayload>("/api/v1/auth/me", {
    method: "GET",
    token,
  });

  if (upstream.ok && upstream.data?.data) {
    return { status: "authenticated", user: upstream.data.data };
  }

  if (upstream.status === 401) {
    return { status: "invalid", reason: "expired", user: null };
  }

  if (upstream.status === 403) {
    const reason =
      upstream.data?.code === "ACCOUNT_SUSPENDED" ? "suspended" : "unverified";
    return { status: "invalid", reason, user: null };
  }

  return { status: "error", user: null };
}
