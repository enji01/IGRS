import { NextRequest } from "next/server";
import { noStoreJson, relayUpstreamJson } from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";
import {
  buildCatalogQueryParams,
  parseCatalogSearchParams,
  sanitizePublicCatalogPayload,
} from "@/lib/validators/public-catalog";

export async function GET(request: NextRequest) {
  const filters = parseCatalogSearchParams(request.nextUrl.searchParams);
  const forwardParams = buildCatalogQueryParams(filters);
  const qs = forwardParams.toString();

  const upstream = await callLaravelApi<Record<string, unknown>>(
    `/api/v1/public/games${qs ? `?${qs}` : ""}`,
    { method: "GET" },
  );

  if (upstream.ok && upstream.data) {
    return noStoreJson(
      sanitizePublicCatalogPayload(upstream.data),
      upstream.status,
    );
  }

  return relayUpstreamJson(request, upstream);
}
