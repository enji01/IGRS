import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import {
  AUTH_COOKIE_NAME,
  buildExpiredCookieOptions,
  isHttpsRequest,
} from "@/lib/auth-cookie";
import { noStoreJson, validateSameOriginMutation } from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";

export async function POST(request: NextRequest) {
  const originError = validateSameOriginMutation(request);
  if (originError) {
    return originError;
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;

  if (token) {
    await callLaravelApi("/api/v1/auth/logout", {
      method: "POST",
      token,
    });
  }

  const response = noStoreJson({ message: "Logged out successfully." }, 200);
  response.cookies.set(
    AUTH_COOKIE_NAME,
    "",
    buildExpiredCookieOptions(isHttpsRequest(request)),
  );

  return response;
}
