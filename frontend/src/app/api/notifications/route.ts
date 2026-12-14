import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import { noStoreJson, relayUpstreamJson } from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";

const ALLOWED_UNREAD_FLAGS = new Set(["true", "false", "1", "0"]);

export async function GET(request: NextRequest) {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token) {
    return noStoreJson(
      { message: "Unauthenticated.", code: "UNAUTHENTICATED" },
      401,
    );
  }

  const searchParams = request.nextUrl.searchParams;
  const query = new URLSearchParams();

  const rawUnreadOnly = searchParams.get("unread_only")?.trim().toLowerCase();
  if (rawUnreadOnly !== undefined && rawUnreadOnly !== "") {
    if (!ALLOWED_UNREAD_FLAGS.has(rawUnreadOnly)) {
      return noStoreJson(
        {
          message: "Validation failed.",
          errors: { unread_only: ["Parameter unread_only tidak valid."] },
        },
        422,
      );
    }
    query.set("unread_only", rawUnreadOnly);
  }

  const rawPage = searchParams.get("page")?.trim();
  if (rawPage !== undefined && rawPage !== "") {
    if (!/^\d+$/.test(rawPage) || Number(rawPage) < 1) {
      return noStoreJson(
        {
          message: "Validation failed.",
          errors: { page: ["Parameter halaman harus berupa angka minimal 1."] },
        },
        422,
      );
    }
    query.set("page", rawPage);
  }

  const rawPerPage = searchParams.get("per_page")?.trim();
  if (rawPerPage !== undefined && rawPerPage !== "") {
    const perPage = Number(rawPerPage);
    if (!/^\d+$/.test(rawPerPage) || perPage < 1 || perPage > 50) {
      return noStoreJson(
        {
          message: "Validation failed.",
          errors: { per_page: ["Jumlah per halaman harus antara 1 sampai 50."] },
        },
        422,
      );
    }
    query.set("per_page", String(perPage));
  }

  const suffix = query.toString() ? `?${query.toString()}` : "";
  const upstream = await callLaravelApi(`/api/v1/notifications${suffix}`, {
    method: "GET",
    token,
  });

  return relayUpstreamJson(request, upstream, {
    clearCookieOnAuthError: "session_only",
  });
}
