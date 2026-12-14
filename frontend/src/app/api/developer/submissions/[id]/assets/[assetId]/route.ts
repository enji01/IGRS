import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import {
  noStoreJson,
  relayUpstreamJson,
  validateSameOriginMutation,
} from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string; assetId: string }> },
) {
  const originError = validateSameOriginMutation(request);
  if (originError) {
    return originError;
  }

  const { id, assetId } = await context.params;
  if (!/^\d+$/.test(id) || !/^\d+$/.test(assetId)) {
    return noStoreJson(
      { message: "Invalid submission or asset identifier.", code: "INVALID_PARAMETER" },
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

  const upstream = await callLaravelApi(
    `/api/v1/developer/submissions/${id}/assets/${assetId}`,
    { method: "DELETE", token },
  );

  return relayUpstreamJson(request, upstream, {
    clearCookieOnAuthError: "session_only",
  });
}
