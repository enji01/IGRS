const BLOCKED_PREFIXES = [
  "/api",
  "/login",
  "/register",
  "/verify-email",
  "/forgot-password",
  "/reset-password",
];

const DEFAULT_REDIRECT = "/dashboard";

function hasControlOrWhitespace(value: string): boolean {
  return /[\u0000-\u0020\u007f]/.test(value);
}

function hasBlockedEncodingOrSlash(value: string): boolean {
  return (
    value.includes("\\") ||
    /%2f/i.test(value) ||
    /%5c/i.test(value)
  );
}

function isBlockedRoute(pathname: string): boolean {
  const lower = pathname.toLowerCase();
  return BLOCKED_PREFIXES.some(
    (prefix) => lower === prefix || lower.startsWith(`${prefix}/`),
  );
}

/**
 * Validates and normalizes internal single-slash route paths, returning null when unsafe or empty.
 */
export function parseSafeInternalPath(candidate: string | null | undefined): string | null {
  if (typeof candidate !== "string") {
    return null;
  }

  const trimmed = candidate.trim();
  if (
    trimmed === "" ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    hasControlOrWhitespace(trimmed) ||
    hasBlockedEncodingOrSlash(trimmed)
  ) {
    return null;
  }

  let decodedOnce = trimmed;
  try {
    decodedOnce = decodeURIComponent(trimmed);
  } catch {
    return null;
  }

  if (
    decodedOnce.startsWith("//") ||
    hasControlOrWhitespace(decodedOnce) ||
    decodedOnce.includes("\\")
  ) {
    return null;
  }

  try {
    const parsed = new URL(trimmed, "https://igrs.local");
    if (parsed.origin !== "https://igrs.local") {
      return null;
    }

    if (!parsed.pathname.startsWith("/") || parsed.pathname.startsWith("//")) {
      return null;
    }

    if (isBlockedRoute(parsed.pathname)) {
      return null;
    }

    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

/**
 * Restricts post-auth redirect targets to safe, internal single-slash routes.
 */
export function sanitizeRedirectPath(candidate: string | null | undefined): string {
  return parseSafeInternalPath(candidate) ?? DEFAULT_REDIRECT;
}
