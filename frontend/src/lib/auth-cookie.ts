export const AUTH_COOKIE_NAME = "igrs_auth_token";
export const AUTH_COOKIE_MAX_AGE = 60 * 60 * 24 * 7;

function isTrustedProxyEnabled(): boolean {
  return process.env.TRUST_PROXY === "true";
}

export function isHttpsRequest(request: Request): boolean {
  if (isTrustedProxyEnabled()) {
    const forwardedProto = request.headers.get("x-forwarded-proto");
    if (forwardedProto) {
      const primaryProto = forwardedProto.split(",")[0]?.trim().toLowerCase();
      if (primaryProto === "https") {
        return true;
      }
      if (primaryProto === "http") {
        return false;
      }
    }
  }

  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function getRequestHost(request: Request): string | null {
  if (isTrustedProxyEnabled()) {
    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    if (forwardedHost) {
      return forwardedHost;
    }
  }

  const host = request.headers.get("host")?.trim();
  return host || null;
}

export function getRequestOrigin(request: Request): string {
  const host = getRequestHost(request);
  if (host) {
    const proto = isHttpsRequest(request) ? "https" : "http";
    return `${proto}://${host}`;
  }

  try {
    return new URL(request.url).origin;
  } catch {
    return "http://localhost:3000";
  }
}

export function buildSessionCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: AUTH_COOKIE_MAX_AGE,
    secure,
  };
}

export function buildExpiredCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: 0,
    secure,
  };
}

export function applyNoStoreHeaders(headers: Headers): void {
  headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  headers.set("Pragma", "no-cache");
  headers.set("Vary", "Cookie");
}
