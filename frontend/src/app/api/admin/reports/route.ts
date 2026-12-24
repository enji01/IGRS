import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import { noStoreJson, relayUpstreamJson } from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";
import {
  adminReportsQuerySchema,
  sanitizeAdminReportsPayload,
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
  const parsed = adminReportsQuerySchema.safeParse({
    status: sp.get("status")?.trim() || undefined,
    target_type: sp.get("target_type")?.trim() || undefined,
    search: sp.get("search")?.trim() || undefined,
    page: sp.get("page")?.trim() || undefined,
    per_page: sp.get("per_page")?.trim() || undefined,
  });
  if (!parsed.success) {
    return noStoreJson(
      {
        message: "Parameter filter laporan komunitas tidak valid.",
        errors: parsed.error.flatten().fieldErrors,
      },
      422,
    );
  }

  const query = new URLSearchParams();
  query.set("status", parsed.data.status);
  query.set("target_type", parsed.data.target_type);
  if (parsed.data.search) {
    query.set("search", parsed.data.search);
  }
  query.set("page", String(parsed.data.page));
  query.set("per_page", String(parsed.data.per_page));

  const upstream = await callLaravelApi<Record<string, unknown>>(
    `/api/v1/admin/reports?${query.toString()}`,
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

  return noStoreJson(sanitizeAdminReportsPayload(upstream.data), 200);
}
