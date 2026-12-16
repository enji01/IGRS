import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import {
  noStoreJson,
  relayUpstreamJson,
  validateMutationPayload,
} from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";
import { storeIndicatorSchema } from "@/lib/validators/admin-governance";

export async function POST(request: NextRequest) {
  const validated = await validateMutationPayload(request, storeIndicatorSchema);
  if (!validated.ok) {
    return validated.response;
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token) {
    return noStoreJson(
      { message: "Unauthenticated.", code: "UNAUTHENTICATED" },
      401,
    );
  }

  const upstream = await callLaravelApi("/api/v1/admin/settings/indicators", {
    method: "POST",
    token,
    body: validated.data,
  });

  return relayUpstreamJson(request, upstream, {
    clearCookieOnAuthError: "session_only",
  });
}
