const MAX_AVATAR_URL_LENGTH = 255;

function isPrivateOrLoopbackIpv4(host: string): boolean {
  const parts = host.split(".");
  if (parts.length !== 4 || !parts.every((p) => /^\d+$/.test(p))) {
    return false;
  }

  const octets = parts.map(Number);
  if (octets.some((n) => n < 0 || n > 255)) {
    return true;
  }

  const [a, b] = octets;

  if (a === 0 || a === 10 || a === 127) {
    return true;
  }
  if (a === 169 && b === 254) {
    return true;
  }
  if (a === 172 && b >= 16 && b <= 31) {
    return true;
  }
  if (a === 192 && b === 168) {
    return true;
  }
  if (a === 100 && b >= 64 && b <= 127) {
    return true;
  }

  return false;
}

function isBlockedIpv6Literal(normalized: string): boolean {
  return (
    normalized === "::" ||
    normalized === "::1" ||
    normalized.startsWith("::ffff:") ||
    normalized.startsWith("fe80:") ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd")
  );
}

function isBlockedHostname(rawHost: string): boolean {
  const isIpv6Literal = rawHost.startsWith("[") || rawHost.includes(":");
  const normalized = rawHost.replace(/^\[|\]$/g, "").replace(/\.$/, "").toLowerCase();

  if (
    normalized === "" ||
    normalized === "localhost" ||
    normalized.endsWith(".localhost") ||
    normalized.endsWith(".local")
  ) {
    return true;
  }

  if (isIpv6Literal && isBlockedIpv6Literal(normalized)) {
    return true;
  }

  return isPrivateOrLoopbackIpv4(normalized);
}

/**
 * Validates external avatar URLs (http/https <= 255 chars, no credentials, no private/loopback hosts).
 */
export function sanitizeAvatarUrl(input: string | null | undefined): string | null {
  if (typeof input !== "string") {
    return null;
  }

  const trimmed = input.trim();
  if (
    trimmed === "" ||
    trimmed.length > MAX_AVATAR_URL_LENGTH ||
    /[\u0000-\u0020\u007f]/.test(trimmed)
  ) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }

    if (parsed.username !== "" || parsed.password !== "") {
      return null;
    }

    if (isBlockedHostname(parsed.hostname)) {
      return null;
    }

    const normalized = parsed.toString();
    return normalized.length <= MAX_AVATAR_URL_LENGTH ? normalized : null;
  } catch {
    return null;
  }
}
