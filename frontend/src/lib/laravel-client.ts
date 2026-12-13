export interface UpstreamResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  data: T;
  retryAfter: string | null;
}

export function getLaravelOrigin(): string {
  const raw = (process.env.LARAVEL_API_URL ?? "http://localhost:8000").trim();
  const withoutTrailingSlash = raw.replace(/\/+$/, "");
  return withoutTrailingSlash.replace(/\/api$/i, "");
}

export function buildUpstreamUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${getLaravelOrigin()}${normalizedPath}`;
}

/**
 * Server-side wrapper for calling Laravel REST API endpoints with timeout & 5xx/non-JSON sanitization.
 */
export async function callLaravelApi<T = Record<string, unknown>>(
  path: string,
  options: {
    method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    token?: string;
    body?: unknown;
    timeoutMs?: number;
  } = {},
): Promise<UpstreamResult<T>> {
  const url = buildUpstreamUrl(path);
  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  let bodyString: string | undefined;
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    bodyString = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? "GET",
      headers,
      body: bodyString,
      cache: "no-store",
      signal: AbortSignal.timeout(options.timeoutMs ?? 10_000),
    });
  } catch (error) {
    const isTimeout = error instanceof Error && error.name === "TimeoutError";
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      data: {
        message: isTimeout
          ? "Server autentikasi melebihi batas waktu. Silakan coba lagi."
          : "Tidak dapat terhubung ke server autentikasi. Silakan coba lagi.",
        code: isTimeout ? "UPSTREAM_TIMEOUT" : "UPSTREAM_UNAVAILABLE",
      } as T,
      retryAfter: null,
    };
  }

  const retryAfter = response.headers.get("retry-after");
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";

  if (response.status >= 500 || !contentType.includes("application/json")) {
    return {
      ok: false,
      status: 502,
      data: {
        message: "Terjadi kesalahan internal pada layanan backend. Silakan coba beberapa saat lagi.",
        code: "UPSTREAM_ERROR",
      } as T,
      retryAfter,
    };
  }

  try {
    const json = (await response.json()) as T;
    return {
      ok: response.ok,
      status: response.status,
      data: json,
      retryAfter,
    };
  } catch {
    return {
      ok: false,
      status: 502,
      data: {
        message: "Respons server backend tidak dapat dibaca.",
        code: "UPSTREAM_INVALID_JSON",
      } as T,
      retryAfter,
    };
  }
}
