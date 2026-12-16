import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import { noStoreJson, relayUpstreamJson } from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";
import { isValidCalendarDate } from "@/lib/validators/admin-governance";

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

  const rawActorType = searchParams.get("actor_type")?.trim().toLowerCase();
  if (rawActorType && rawActorType !== "all") {
    if (rawActorType !== "human" && rawActorType !== "system") {
      return noStoreJson(
        {
          message: "Validation failed.",
          errors: { actor_type: ["Tipe aktor tidak valid."] },
        },
        422,
      );
    }
    query.set("actor_type", rawActorType);
  }

  const rawAction = searchParams.get("action")?.trim();
  if (rawAction) {
    if (rawAction.length > 100) {
      return noStoreJson(
        {
          message: "Validation failed.",
          errors: { action: ["Filter aksi maksimal 100 karakter."] },
        },
        422,
      );
    }
    query.set("action", rawAction);
  }

  const dateFrom = searchParams.get("date_from")?.trim();
  if (dateFrom) {
    if (!isValidCalendarDate(dateFrom)) {
      return noStoreJson(
        {
          message: "Validation failed.",
          errors: { date_from: ["Tanggal awal harus berformat YYYY-MM-DD."] },
        },
        422,
      );
    }
    query.set("date_from", dateFrom);
  }

  const dateTo = searchParams.get("date_to")?.trim();
  if (dateTo) {
    if (!isValidCalendarDate(dateTo)) {
      return noStoreJson(
        {
          message: "Validation failed.",
          errors: { date_to: ["Tanggal akhir harus berformat YYYY-MM-DD."] },
        },
        422,
      );
    }
    query.set("date_to", dateTo);
  }

  if (dateFrom && dateTo && dateTo < dateFrom) {
    return noStoreJson(
      {
        message: "Validation failed.",
        errors: {
          date_to: ["Tanggal akhir tidak boleh lebih awal dari tanggal awal."],
        },
      },
      422,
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
  const upstream = await callLaravelApi(`/api/v1/admin/audit-logs${suffix}`, {
    method: "GET",
    token,
  });

  return relayUpstreamJson(request, upstream, {
    clearCookieOnAuthError: "session_only",
  });
}
