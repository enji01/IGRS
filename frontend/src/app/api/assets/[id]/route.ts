import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { AUTH_COOKIE_NAME, applyNoStoreHeaders } from "@/lib/auth-cookie";
import { noStoreJson, relayUpstreamJson } from "@/lib/bff-security";
import { fetchLaravelAssetStream } from "@/lib/laravel-client";
import { INLINE_STREAM_MIME_ALLOWLIST } from "@/lib/validators/submission";

const VALID_RANGE_REGEX = /^bytes=(?:\d+-\d*|-\d+)$/i;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return noStoreJson(
      { message: "Invalid asset identifier.", code: "INVALID_PARAMETER" },
      400,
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

  const rangeHeader = request.headers.get("range");
  if (rangeHeader !== null && !VALID_RANGE_REGEX.test(rangeHeader.trim())) {
    return noStoreJson(
      { message: "Invalid Range header.", code: "RANGE_NOT_SATISFIABLE" },
      416,
    );
  }

  const result = await fetchLaravelAssetStream(`/api/v1/assets/${id}`, {
    token,
    rangeHeader: rangeHeader?.trim() ?? null,
    signal: request.signal,
  });

  if (!result.ok) {
    return relayUpstreamJson(request, result.upstream, {
      clearCookieOnAuthError: "session_only",
    });
  }

  const upstream = result.response;

  if (upstream.status !== 200 && upstream.status !== 206) {
    const contentType = upstream.headers.get("content-type")?.toLowerCase() ?? "";
    const retryAfter = upstream.headers.get("retry-after");
    const contentRange = upstream.headers.get("content-range");

    if (upstream.status === 416) {
      await upstream.body?.cancel().catch(() => {});
      return noStoreJson(
        { message: "Requested byte range cannot be satisfied.", code: "RANGE_NOT_SATISFIABLE" },
        416,
        contentRange ? { "Content-Range": contentRange } : undefined,
      );
    }

    if (upstream.status >= 500 || !contentType.includes("application/json")) {
      await upstream.body?.cancel().catch(() => {});
      return noStoreJson(
        {
          message: "Terjadi gangguan saat memuat aset privat dari server.",
          code: "UPSTREAM_ERROR",
        },
        502,
        retryAfter ? { "Retry-After": retryAfter } : undefined,
      );
    }

    const errorData = (await upstream.json().catch(() => ({
      message: "Akses aset ditolak atau tidak ditemukan.",
    }))) as Record<string, unknown>;

    return relayUpstreamJson(
      request,
      {
        ok: false,
        status: upstream.status,
        data: errorData,
        retryAfter,
      },
      { clearCookieOnAuthError: "session_only" },
    );
  }

  const rawMime =
    upstream.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
  const isInlineSafe = INLINE_STREAM_MIME_ALLOWLIST.has(rawMime);

  const headers = new Headers();
  applyNoStoreHeaders(headers);
  headers.set("Vary", "Cookie");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Security-Policy", "default-src 'none'");
  headers.set(
    "Content-Type",
    isInlineSafe ? rawMime : "application/octet-stream",
  );
  headers.set(
    "Content-Disposition",
    isInlineSafe ? "inline" : "attachment",
  );

  for (const passthrough of ["content-range", "accept-ranges", "content-length"]) {
    const value = upstream.headers.get(passthrough);
    if (value) {
      headers.set(passthrough, value);
    }
  }

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers,
  });
}
