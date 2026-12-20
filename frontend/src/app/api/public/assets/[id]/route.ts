import { NextRequest, NextResponse } from "next/server";
import { applyNoStoreHeaders } from "@/lib/auth-cookie";
import { noStoreJson } from "@/lib/bff-security";
import { fetchLaravelAssetStream } from "@/lib/laravel-client";
import { PUBLIC_IMAGE_MIME_ALLOWLIST } from "@/lib/validators/public-catalog";

function notFoundAssetResponse() {
  return noStoreJson(
    {
      message: "Public asset not found.",
      code: "PUBLIC_ASSET_NOT_FOUND",
    },
    404,
  );
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const parsedId = Number(id);
  if (
    !/^\d+$/.test(id) ||
    id !== String(parsedId) ||
    !Number.isSafeInteger(parsedId) ||
    parsedId < 1
  ) {
    return notFoundAssetResponse();
  }

  const result = await fetchLaravelAssetStream(`/api/v1/public/assets/${parsedId}`, {
    signal: request.signal,
  });

  if (!result.ok) {
    return noStoreJson(
      result.upstream.data,
      result.upstream.status,
      result.upstream.retryAfter
        ? { "Retry-After": result.upstream.retryAfter }
        : undefined,
    );
  }

  const upstream = result.response;

  if (upstream.status === 429) {
    const retryAfter = upstream.headers.get("retry-after");
    await upstream.body?.cancel().catch(() => {});
    return noStoreJson(
      {
        message: "Terlalu banyak permintaan gambar. Silakan coba sesaat lagi.",
        code: "TOO_MANY_REQUESTS",
      },
      429,
      retryAfter ? { "Retry-After": retryAfter } : undefined,
    );
  }

  if (upstream.status >= 500) {
    await upstream.body?.cancel().catch(() => {});
    return noStoreJson(
      {
        message: "Terjadi gangguan saat memuat gambar publik.",
        code: "UPSTREAM_ERROR",
      },
      502,
    );
  }

  if (upstream.status !== 200 && upstream.status !== 206) {
    await upstream.body?.cancel().catch(() => {});
    return notFoundAssetResponse();
  }

  const rawMime =
    upstream.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!PUBLIC_IMAGE_MIME_ALLOWLIST.has(rawMime)) {
    await upstream.body?.cancel().catch(() => {});
    return notFoundAssetResponse();
  }

  const headers = new Headers();
  applyNoStoreHeaders(headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Security-Policy", "default-src 'none'");
  headers.set("Content-Type", rawMime);
  headers.set("Content-Disposition", "inline");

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
