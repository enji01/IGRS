import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import { noStoreJson, relayUpstreamJson } from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";
import { ALLOWED_ROLE_SLUGS } from "@/lib/validators/admin-governance";

const ALLOWED_TRASHED_FLAGS = new Set(["true", "false", "1", "0"]);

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

  const rawSearch = searchParams.get("search")?.trim();
  if (rawSearch) {
    if (rawSearch.length > 100) {
      return noStoreJson(
        {
          message: "Validation failed.",
          errors: { search: ["Kata kunci pencarian maksimal 100 karakter."] },
        },
        422,
      );
    }
    query.set("search", rawSearch);
  }

  const rawRole = searchParams.get("role")?.trim().toLowerCase();
  if (rawRole && rawRole !== "all") {
    if (!(ALLOWED_ROLE_SLUGS as readonly string[]).includes(rawRole)) {
      return noStoreJson(
        {
          message: "Validation failed.",
          errors: { role: ["Filter peran pengguna tidak valid."] },
        },
        422,
      );
    }
    query.set("role", rawRole);
  }

  const rawStatus = searchParams.get("account_status")?.trim().toLowerCase();
  if (rawStatus && rawStatus !== "all") {
    if (rawStatus !== "active" && rawStatus !== "suspended") {
      return noStoreJson(
        {
          message: "Validation failed.",
          errors: { account_status: ["Status akun tidak valid."] },
        },
        422,
      );
    }
    query.set("account_status", rawStatus);
  }

  const rawIncludeTrashed = searchParams
    .get("include_trashed")
    ?.trim()
    .toLowerCase();
  if (rawIncludeTrashed !== undefined && rawIncludeTrashed !== "") {
    if (!ALLOWED_TRASHED_FLAGS.has(rawIncludeTrashed)) {
      return noStoreJson(
        {
          message: "Validation failed.",
          errors: {
            include_trashed: ["Parameter include_trashed tidak valid."],
          },
        },
        422,
      );
    }
    query.set(
      "include_trashed",
      rawIncludeTrashed === "true" || rawIncludeTrashed === "1"
        ? "true"
        : "false",
    );
  }

  const rawPage = searchParams.get("page")?.trim();
  if (rawPage) {
    if (!/^\d+$/.test(rawPage) || Number(rawPage) < 1) {
      return noStoreJson(
        {
          message: "Validation failed.",
          errors: { page: ["Halaman tidak valid."] },
        },
        422,
      );
    }
    query.set("page", rawPage);
  }

  const rawPerPage = searchParams.get("per_page")?.trim();
  if (rawPerPage) {
    const perPage = Number(rawPerPage);
    if (!/^\d+$/.test(rawPerPage) || perPage < 1 || perPage > 100) {
      return noStoreJson(
        {
          message: "Validation failed.",
          errors: { per_page: ["Jumlah per halaman harus 1 sampai 100."] },
        },
        422,
      );
    }
    query.set("per_page", String(perPage));
  }

  const suffix = query.toString() ? `?${query.toString()}` : "";
  const upstream = await callLaravelApi(`/api/v1/admin/users${suffix}`, {
    method: "GET",
    token,
  });

  return relayUpstreamJson(request, upstream, {
    clearCookieOnAuthError: "session_only",
  });
}
