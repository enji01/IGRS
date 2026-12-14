import { NextRequest, NextResponse } from "next/server";
import type { ZodType } from "zod";
import {
  AUTH_COOKIE_NAME,
  applyNoStoreHeaders,
  buildExpiredCookieOptions,
  getRequestHost,
  isHttpsRequest,
} from "@/lib/auth-cookie";
import type { UpstreamResult } from "@/lib/laravel-client";

export function noStoreJson(
  payload: unknown,
  status = 200,
  extraHeaders?: Record<string, string>,
): NextResponse {
  const response = NextResponse.json(payload, { status });
  applyNoStoreHeaders(response.headers);

  if (extraHeaders) {
    for (const [key, value] of Object.entries(extraHeaders)) {
      response.headers.set(key, value);
    }
  }

  return response;
}

/**
 * Enforces same-origin Origin (or Referer fallback) against Host on state-changing BFF routes.
 */
export function validateSameOriginMutation(request: NextRequest): NextResponse | null {
  const hostHeader = getRequestHost(request);

  if (!hostHeader) {
    return noStoreJson(
      { message: "Forbidden cross-origin request.", code: "INVALID_ORIGIN" },
      403,
    );
  }

  const originHeader = request.headers.get("origin");
  const refererHeader = request.headers.get("referer");
  const sourceHeader = originHeader || refererHeader;

  if (!sourceHeader) {
    return noStoreJson(
      { message: "Forbidden cross-origin request.", code: "MISSING_ORIGIN" },
      403,
    );
  }

  try {
    const parsedSource = new URL(sourceHeader);
    if (parsedSource.host.toLowerCase() !== hostHeader.toLowerCase()) {
      return noStoreJson(
        { message: "Forbidden cross-origin request.", code: "INVALID_ORIGIN" },
        403,
      );
    }
  } catch {
    return noStoreJson(
      { message: "Forbidden cross-origin request.", code: "INVALID_ORIGIN" },
      403,
    );
  }

  return null;
}

export async function parseJsonBody(
  request: NextRequest,
): Promise<{ ok: true; data: unknown } | { ok: false; response: NextResponse }> {
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";

  if (!contentType.includes("application/json")) {
    return {
      ok: false,
      response: noStoreJson(
        { message: "Content-Type must be application/json.", code: "INVALID_CONTENT_TYPE" },
        415,
      ),
    };
  }

  try {
    const data = await request.json();
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      response: noStoreJson(
        { message: "Malformed JSON request body.", code: "INVALID_JSON" },
        400,
      ),
    };
  }
}

export type ClearCookieOnAuthErrorMode = boolean | "session_only";

const SESSION_INVALIDATION_CODES = new Set([
  "ACCOUNT_SUSPENDED",
  "EMAIL_NOT_VERIFIED",
  "ACCOUNT_UNAVAILABLE",
]);

export function isSessionInvalidationCode(code: unknown): boolean {
  return typeof code === "string" && SESSION_INVALIDATION_CODES.has(code);
}

function shouldClearAuthCookie<T>(
  upstream: UpstreamResult<T>,
  mode: ClearCookieOnAuthErrorMode | undefined,
): boolean {
  if (!mode) {
    return false;
  }

  if (upstream.status === 401) {
    return true;
  }

  if (upstream.status !== 403) {
    return false;
  }

  if (mode === true) {
    return true;
  }

  const code = (upstream.data as { code?: unknown } | null)?.code;
  return isSessionInvalidationCode(code);
}

export function relayUpstreamJson<T = Record<string, unknown>>(
  request: NextRequest,
  upstream: UpstreamResult<T>,
  options: { clearCookieOnAuthError?: ClearCookieOnAuthErrorMode } = {},
): NextResponse {
  const extraHeaders = upstream.retryAfter
    ? { "Retry-After": upstream.retryAfter }
    : undefined;

  const response = noStoreJson(upstream.data, upstream.status, extraHeaders);

  if (shouldClearAuthCookie(upstream, options.clearCookieOnAuthError)) {
    response.cookies.set(
      AUTH_COOKIE_NAME,
      "",
      buildExpiredCookieOptions(isHttpsRequest(request)),
    );
  }

  return response;
}

export async function validateMutationPayload<T>(
  request: NextRequest,
  schema: ZodType<T>,
): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse }> {
  const originError = validateSameOriginMutation(request);
  if (originError) {
    return { ok: false, response: originError };
  }

  const parsedBody = await parseJsonBody(request);
  if (!parsedBody.ok) {
    return parsedBody;
  }

  const result = schema.safeParse(parsedBody.data);
  if (!result.success) {
    return {
      ok: false,
      response: noStoreJson(
        {
          message: "Validation failed.",
          errors: result.error.flatten().fieldErrors,
        },
        422,
      ),
    };
  }

  return { ok: true, data: result.data };
}
