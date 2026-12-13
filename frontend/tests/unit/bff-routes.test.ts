import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const cookieJar = new Map<string, string>();
const mockCookieStore = {
  get: vi.fn((name: string) => {
    const value = cookieJar.get(name);
    return value !== undefined ? { name, value } : undefined;
  }),
  set: vi.fn((name: string, value: string) => {
    cookieJar.set(name, value);
  }),
  delete: vi.fn((name: string) => {
    cookieJar.delete(name);
  }),
};

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => mockCookieStore),
}));

import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as meGet } from "@/app/api/auth/me/route";
import { GET as sessionClearGet } from "@/app/api/auth/session-clear/route";
import { GET as verifyEmailGet } from "@/app/api/auth/verify-email/route";
import { PATCH as profilePatch } from "@/app/api/profile/route";

function makeJsonRequest(
  url: string,
  method: string,
  body?: unknown,
  headers: Record<string, string> = {},
): NextRequest {
  return new NextRequest(url, {
    method,
    headers: {
      host: "127.0.0.1:3000",
      origin: "http://127.0.0.1:3000",
      "content-type": "application/json",
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("BFF Auth & Profile Route Handlers", () => {
  beforeEach(() => {
    cookieJar.clear();
    process.env.LARAVEL_API_URL = "http://127.0.0.1:4010";
    delete process.env.TRUST_PROXY;
    vi.restoreAllMocks();
  });

  it("sets HttpOnly cookie on login, injects device_name, strips raw token, and adds no-store headers", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          message: "Login successful.",
          data: {
            token: "secret-sanctum-token-999",
            token_type: "Bearer",
            user: {
              id: 1,
              full_name: "Raka Player",
              username: "raka",
              email: "raka@example.com",
              account_status: "active",
              roles: [{ id: 1, slug: "player", name: "Player" }],
              created_at: "2026-12-13T10:00:00+00:00",
            },
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await loginPost(
      makeJsonRequest("http://127.0.0.1:3000/api/auth/login", "POST", {
        email: "raka@example.com",
        password: "Password123",
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");

    const setCookieHeader = response.headers.get("set-cookie") ?? "";
    expect(setCookieHeader).toContain("igrs_auth_token=secret-sanctum-token-999");
    expect(setCookieHeader.toLowerCase()).toContain("httponly");
    expect(setCookieHeader.toLowerCase()).toContain("samesite=lax");
    expect(setCookieHeader.toLowerCase()).not.toContain("secure");

    const json = await response.json();
    expect(json.data.token).toBeUndefined();
    expect(json.data.token_type).toBeUndefined();
    expect(json.data.user.email).toBe("raka@example.com");

    const upstreamCall = fetchMock.mock.calls[0];
    const sentBody = JSON.parse(String(upstreamCall[1]?.body));
    expect(sentBody.device_name).toBe("igrs-web-bff");
  });

  it("blocks cross-origin POST and malformed JSON, and forwards 429 Retry-After cleanly", async () => {
    const crossOriginRes = await loginPost(
      makeJsonRequest(
        "http://127.0.0.1:3000/api/auth/login",
        "POST",
        { email: "a@b.com", password: "Password123" },
        { origin: "https://evil.com" },
      ),
    );
    expect(crossOriginRes.status).toBe(403);

    const malformedReq = new NextRequest("http://127.0.0.1:3000/api/auth/login", {
      method: "POST",
      headers: {
        host: "127.0.0.1:3000",
        origin: "http://127.0.0.1:3000",
        "content-type": "application/json",
      },
      body: "{bad-json",
    });
    const malformedRes = await loginPost(malformedReq);
    expect(malformedRes.status).toBe(400);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: "Too Many Attempts." }), {
          status: 429,
          headers: { "content-type": "application/json", "retry-after": "45" },
        }),
      ),
    );

    const throttledRes = await loginPost(
      makeJsonRequest("http://127.0.0.1:3000/api/auth/login", "POST", {
        email: "a@b.com",
        password: "Password123",
      }),
    );
    expect(throttledRes.status).toBe(429);
    expect(throttledRes.headers.get("retry-after")).toBe("45");
  });

  it("keeps logout idempotent 200 and clears cookie on invalid /me", async () => {
    // Even without a cookie, logout returns 200 idempotently
    const emptyLogout = await logoutPost(
      makeJsonRequest("http://127.0.0.1:3000/api/auth/logout", "POST"),
    );
    expect(emptyLogout.status).toBe(200);

    cookieJar.set("igrs_auth_token", "dead-token");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: "Unauthenticated." }), {
          status: 401,
          headers: { "content-type": "application/json" },
        }),
      ),
    );

    const meRes = await meGet(
      new NextRequest("http://127.0.0.1:3000/api/auth/me", { method: "GET" }),
    );
    expect(meRes.status).toBe(401);
    expect(meRes.headers.get("set-cookie")).toContain("igrs_auth_token=;");
  });

  it("D1-A: session-clear preserves active cookie on 200 /me and clears only on 401/403 while sanitizing redirect", async () => {
    cookieJar.set("igrs_auth_token", "valid-token");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "ok", data: { id: 1 } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      ),
    );

    const activeClear = await sessionClearGet(
      new NextRequest(
        "http://127.0.0.1:3000/api/auth/session-clear?redirect=/profile",
        { method: "GET", headers: { host: "127.0.0.1:3000" } },
      ),
    );
    expect(activeClear.status).toBe(307);
    expect(activeClear.headers.get("location")).toContain("/dashboard");
    expect(cookieJar.get("igrs_auth_token")).toBe("valid-token");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "Too Many Requests" }), {
          status: 429,
          headers: { "content-type": "application/json" },
        }),
      ),
    );

    const rateLimitedClear = await sessionClearGet(
      new NextRequest(
        "http://127.0.0.1:3000/api/auth/session-clear?redirect=/profile",
        { method: "GET", headers: { host: "127.0.0.1:3000" } },
      ),
    );
    expect(rateLimitedClear.status).toBe(307);
    expect(rateLimitedClear.headers.get("location")).toContain("/dashboard");
    expect(cookieJar.get("igrs_auth_token")).toBe("valid-token");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "Suspended", code: "ACCOUNT_SUSPENDED" }), {
          status: 403,
          headers: { "content-type": "application/json" },
        }),
      ),
    );

    const expiredClear = await sessionClearGet(
      new NextRequest(
        "http://127.0.0.1:3000/api/auth/session-clear?redirect=https://evil.com&reason=suspended",
        { method: "GET", headers: { host: "127.0.0.1:3000" } },
      ),
    );
    expect(expiredClear.status).toBe(307);
    const redirectLocation = new URL(
      expiredClear.headers.get("location") ?? "",
    );
    expect(["127.0.0.1", "localhost"]).toContain(redirectLocation.hostname);
    expect(`${redirectLocation.pathname}${redirectLocation.search}`).toBe(
      "/login?redirect=%2Fdashboard&reason=suspended",
    );
    expect(expiredClear.headers.get("set-cookie")).toContain("igrs_auth_token=;");
  });

  it("validates verify-email query params against traversal and forwards only expires and signature", async () => {
    const badId = await verifyEmailGet(
      new NextRequest(
        "http://127.0.0.1:3000/api/auth/verify-email?id=../../admin&hash=" +
          "a".repeat(40) +
          "&expires=9999999&signature=sig123",
      ),
    );
    expect(badId.status).toBe(400);

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ message: "Verified", data: { verified: true } }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const validHash = "a".repeat(40);
    const okRes = await verifyEmailGet(
      new NextRequest(
        `http://127.0.0.1:3000/api/auth/verify-email?id=7&hash=${validHash}&expires=1800000000&signature=hmac123&utm_source=mail`,
      ),
    );
    expect(okRes.status).toBe(200);
    expect(fetchMock.mock.calls[0][0]).toBe(
      `http://127.0.0.1:4010/api/v1/auth/verify-email/7/${validHash}?expires=1800000000&signature=hmac123`,
    );
  });

  it("forwards explicit null profile_picture on PATCH /api/profile and sanitizes upstream 500 HTML errors", async () => {
    cookieJar.set("igrs_auth_token", "valid-token");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "Updated",
            data: { id: 1, profile_picture: null },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response("<html><body>SQLSTATE stack trace leak</body></html>", {
          status: 500,
          headers: { "content-type": "text/html" },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const patchRes = await profilePatch(
      makeJsonRequest("http://127.0.0.1:3000/api/profile", "PATCH", {
        full_name: "Raka Baru",
        profile_picture: null,
      }),
    );
    expect(patchRes.status).toBe(200);
    const forwardedPayload = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect("profile_picture" in forwardedPayload).toBe(true);
    expect(forwardedPayload.profile_picture).toBeNull();

    const errorRes = await profilePatch(
      makeJsonRequest("http://127.0.0.1:3000/api/profile", "PATCH", {
        full_name: "Raka Baru",
      }),
    );
    expect(errorRes.status).toBe(502);
    const errorJson = await errorRes.json();
    expect(JSON.stringify(errorJson)).not.toContain("SQLSTATE");
  });

  it("ignores X-Forwarded-Host unless TRUST_PROXY=true and rejects upstream 200 login missing token", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ message: "Invalid credentials." }), {
            status: 401,
            headers: { "content-type": "application/json" },
          }),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ message: "OK", data: { user: { id: 1 } } }),
            {
              status: 200,
              headers: { "content-type": "application/json" },
            },
          ),
        ),
    );

    const spoofedRes = await loginPost(
      makeJsonRequest(
        "http://127.0.0.1:3000/api/auth/login",
        "POST",
        { email: "raka@example.com", password: "Password123" },
        { "x-forwarded-host": "evil.com" },
      ),
    );
    expect(spoofedRes.status).toBe(401);

    const incompleteRes = await loginPost(
      makeJsonRequest("http://127.0.0.1:3000/api/auth/login", "POST", {
        email: "raka@example.com",
        password: "Password123",
      }),
    );
    expect(incompleteRes.status).toBe(502);
    expect(incompleteRes.headers.get("set-cookie")).toBeNull();
  });
});
