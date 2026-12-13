import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import {
  noStoreJson,
  relayUpstreamJson,
  validateMutationPayload,
} from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";
import { profileUpdateSchema } from "@/lib/validators/auth";

export async function PATCH(request: NextRequest) {
  const validated = await validateMutationPayload(request, profileUpdateSchema);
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

  const upstream = await callLaravelApi("/api/v1/profile", {
    method: "PATCH",
    token,
    body: {
      full_name: validated.data.full_name,
      ...(validated.data.profile_picture !== undefined
        ? { profile_picture: validated.data.profile_picture }
        : {}),
    },
  });

  return relayUpstreamJson(request, upstream, { clearCookieOnAuthError: true });
}
