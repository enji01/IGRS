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
 * Restricts post-auth redirect targets to safe, internal single-slash routes.
 */
export function sanitizeRedirectPath(candidate: string | null | undefined): string {
  if (typeof candidate !== "string") {
    return DEFAULT_REDIRECT;
  }

  const trimmed = candidate.trim();
  if (
    trimmed === "" ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    hasControlOrWhitespace(trimmed) ||
    hasBlockedEncodingOrSlash(trimmed)
  ) {
    return DEFAULT_REDIRECT;
  }

  let decodedOnce = trimmed;
  try {
    decodedOnce = decodeURIComponent(trimmed);
  } catch {
    return DEFAULT_REDIRECT;
  }

  if (
    decodedOnce.startsWith("//") ||
    hasControlOrWhitespace(decodedOnce) ||
    decodedOnce.includes("\\")
  ) {
    return DEFAULT_REDIRECT;
  }

  try {
    const parsed = new URL(trimmed, "https://igrs.local");
    if (parsed.origin !== "https://igrs.local") {
      return DEFAULT_REDIRECT;
    }

    if (!parsed.pathname.startsWith("/") || parsed.pathname.startsWith("//")) {
      return DEFAULT_REDIRECT;
    }

    if (isBlockedRoute(parsed.pathname)) {
      return DEFAULT_REDIRECT;
    }

    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return DEFAULT_REDIRECT;
  }
}
