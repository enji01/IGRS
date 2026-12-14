const MAX_EXTERNAL_URL_LENGTH = 255;

/**
 * Sanitizes external studio website URLs for safe rendering and submission (http/https only, no userinfo, max 255 chars).
 */
export function sanitizeExternalHttpUrl(
  input: string | null | undefined,
): string | null {
  if (typeof input !== "string") {
    return null;
  }

  const trimmed = input.trim();
  if (
    trimmed === "" ||
    trimmed.length > MAX_EXTERNAL_URL_LENGTH ||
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

    const normalized = parsed.toString();
    return normalized.length <= MAX_EXTERNAL_URL_LENGTH ? normalized : null;
  } catch {
    return null;
  }
}
