import type { BffErrorState } from "@/lib/bff-error";

export function isAdminAuthInvalidCode(status: number, code?: string): boolean {
  return (
    status === 401 ||
    code === "UNAUTHENTICATED" ||
    code === "TOKEN_EXPIRED" ||
    code === "ACCOUNT_SUSPENDED" ||
    code === "EMAIL_NOT_VERIFIED" ||
    code === "ACCOUNT_UNAVAILABLE"
  );
}

export function extractBffFieldError(
  parsed: BffErrorState,
  fieldKeys: readonly string[],
): string {
  for (const key of fieldKeys) {
    const first = parsed.fieldErrors[key]?.[0];
    if (first) {
      return first;
    }
  }
  return parsed.message;
}
