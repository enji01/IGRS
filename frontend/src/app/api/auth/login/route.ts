import { NextRequest } from "next/server";
import {
  AUTH_COOKIE_NAME,
  buildSessionCookieOptions,
  isHttpsRequest,
} from "@/lib/auth-cookie";
import {
  noStoreJson,
  relayUpstreamJson,
  validateMutationPayload,
} from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";
import { loginSchema } from "@/lib/validators/auth";

interface LoginUpstreamPayload {
  message?: string;
  code?: string;
  errors?: Record<string, string[]>;
  data?: {
    token?: string;
    token_type?: string;
    user?: Record<string, unknown>;
  };
}

export async function POST(request: NextRequest) {
  const validated = await validateMutationPayload(request, loginSchema);
  if (!validated.ok) {
    return validated.response;
  }

  const upstream = await callLaravelApi<LoginUpstreamPayload>(
    "/api/v1/auth/login",
    {
      method: "POST",
      body: {
        ...validated.data,
        device_name: "igrs-web-bff",
      },
    },
  );

  if (!upstream.ok) {
    return relayUpstreamJson(request, upstream);
  }

  if (!upstream.data?.data?.token) {
    return noStoreJson(
      {
        message: "Respons autentikasi dari server tidak lengkap.",
        code: "UPSTREAM_INVALID_PAYLOAD",
      },
      502,
    );
  }

  const response = noStoreJson(
    {
      message: upstream.data.message ?? "Login successful.",
      data: {
        user: upstream.data.data.user ?? null,
      },
    },
    200,
  );

  response.cookies.set(
    AUTH_COOKIE_NAME,
    upstream.data.data.token,
    buildSessionCookieOptions(isHttpsRequest(request)),
  );

  return response;
}
