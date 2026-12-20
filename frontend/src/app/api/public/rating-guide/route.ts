import { NextRequest } from "next/server";
import { relayUpstreamJson } from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";

export async function GET(request: NextRequest) {
  const upstream = await callLaravelApi<Record<string, unknown>>(
    "/api/v1/public/rating-guide",
    { method: "GET" },
  );

  return relayUpstreamJson(request, upstream);
}
