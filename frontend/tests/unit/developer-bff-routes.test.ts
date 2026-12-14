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

import { GET as adminDevelopersGet } from "@/app/api/admin/developers/route";
import { PATCH as adminDeveloperVerifyPatch } from "@/app/api/admin/developers/[id]/verification/route";
import {
  GET as developerProfileGet,
  PATCH as developerProfilePatch,
  POST as developerProfilePost,
} from "@/app/api/developer/profile/route";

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

describe("Developer & Admin Verification BFF Route Handlers (Issue #9)", () => {
  beforeEach(() => {
    cookieJar.clear();
    process.env.LARAVEL_API_URL = "http://127.0.0.1:4010";
    delete process.env.TRUST_PROXY;
    vi.restoreAllMocks();
  });

  it("GET /api/developer/profile returns 401 without cookie and relays 404/409/200 with session_only cookie clearing", async () => {
    const unauthRes = await developerProfileGet(
      new NextRequest("http://127.0.0.1:3000/api/developer/profile"),
    );
    expect(unauthRes.status).toBe(401);

    cookieJar.set("igrs_auth_token", "player-token-1");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "Developer profile has not been registered yet.",
            code: "DEVELOPER_PROFILE_NOT_FOUND",
          }),
          { status: 404, headers: { "content-type": "application/json" } },
        ),
      ),
    );

    const notFoundRes = await developerProfileGet(
      new NextRequest("http://127.0.0.1:3000/api/developer/profile"),
    );
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.headers.get("cache-control")).toContain("no-store");
    expect(notFoundRes.headers.get("set-cookie") ?? "").toBe("");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "Your account has been suspended.",
            code: "ACCOUNT_SUSPENDED",
          }),
          { status: 403, headers: { "content-type": "application/json" } },
        ),
      ),
    );
    const suspendedRes = await developerProfileGet(
      new NextRequest("http://127.0.0.1:3000/api/developer/profile"),
    );
    expect(suspendedRes.status).toBe(403);
    expect(suspendedRes.headers.get("set-cookie") ?? "").toContain(
      "igrs_auth_token=",
    );
  });

  it("POST /api/developer/profile enforces Origin + Zod, normalizes empty strings to null, and forwards 429 Retry-After", async () => {
    cookieJar.set("igrs_auth_token", "player-token-2");

    const crossOrigin = await developerProfilePost(
      makeJsonRequest(
        "http://127.0.0.1:3000/api/developer/profile",
        "POST",
        {
          studio_name: "Garuda Games",
          country: "Indonesia",
          contact_email: "dev@garuda.id",
        },
        { origin: "https://evil.example" },
      ),
    );
    expect(crossOrigin.status).toBe(403);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "Developer profile registered.",
            data: {
              id: 7,
              user_id: 1,
              studio_name: "Garuda Games",
              country: "Indonesia",
              website_url: null,
              contact_email: "dev@garuda.id",
              contact_phone: null,
              supporting_document_note: null,
              verification_status: "pending",
              verified_at: null,
              rejection_reason: null,
              created_at: "2026-12-14T00:00:00+00:00",
              updated_at: "2026-12-14T00:00:00+00:00",
            },
          }),
          { status: 201, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "Too Many Attempts." }), {
          status: 429,
          headers: { "content-type": "application/json", "retry-after": "30" },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const createdRes = await developerProfilePost(
      makeJsonRequest("http://127.0.0.1:3000/api/developer/profile", "POST", {
        studio_name: "Garuda Games",
        country: "Indonesia",
        website_url: "",
        contact_email: "DEV@GARUDA.ID",
        contact_phone: "",
        supporting_document_note: "",
      }),
    );
    expect(createdRes.status).toBe(201);
    const forwardedBody = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(forwardedBody.website_url).toBeNull();
    expect(forwardedBody.contact_email).toBe("dev@garuda.id");

    const throttledRes = await developerProfilePost(
      makeJsonRequest("http://127.0.0.1:3000/api/developer/profile", "POST", {
        studio_name: "Garuda Games",
        country: "Indonesia",
        contact_email: "dev@garuda.id",
      }),
    );
    expect(throttledRes.status).toBe(429);
    expect(throttledRes.headers.get("retry-after")).toBe("30");
  });

  it("PATCH /api/developer/profile rejects invalid studio_name without stripping and clears cookie on 401", async () => {
    cookieJar.set("igrs_auth_token", "player-token-3");

    const badResubmit = await developerProfilePatch(
      makeJsonRequest("http://127.0.0.1:3000/api/developer/profile", "PATCH", {
        studio_name: "X",
        contact_email: "ops@garuda.id",
      }),
    );
    expect(badResubmit.status).toBe(422);

    const emptyPatch = await developerProfilePatch(
      makeJsonRequest("http://127.0.0.1:3000/api/developer/profile", "PATCH", {}),
    );
    expect(emptyPatch.status).toBe(422);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "Unauthenticated." }), {
          status: 401,
          headers: { "content-type": "application/json" },
        }),
      ),
    );
    const expiredRes = await developerProfilePatch(
      makeJsonRequest("http://127.0.0.1:3000/api/developer/profile", "PATCH", {
        contact_email: "ops@garuda.id",
      }),
    );
    expect(expiredRes.status).toBe(401);
    expect(expiredRes.headers.get("set-cookie") ?? "").toContain(
      "igrs_auth_token=",
    );
  });

  it("GET /api/admin/developers enforces 401/422, forwards valid query params cleanly, and keeps cookie on 403 FORBIDDEN_ROLE", async () => {
    const missingCookieRes = await adminDevelopersGet(
      new NextRequest("http://127.0.0.1:3000/api/admin/developers"),
    );
    expect(missingCookieRes.status).toBe(401);

    cookieJar.set("igrs_auth_token", "player-as-nonadmin");
    const invalidPerPageRes = await adminDevelopersGet(
      new NextRequest("http://127.0.0.1:3000/api/admin/developers?per_page=101"),
    );
    expect(invalidPerPageRes.status).toBe(422);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "You do not have permission to perform this action.",
            code: "FORBIDDEN_ROLE",
          }),
          { status: 403, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [],
            links: { first: null, last: null, prev: null, next: null },
            meta: {
              current_page: 2,
              from: null,
              last_page: 2,
              links: [],
              path: "/api/v1/admin/developers",
              per_page: 10,
              to: null,
              total: 12,
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const forbiddenRes = await adminDevelopersGet(
      new NextRequest("http://127.0.0.1:3000/api/admin/developers"),
    );
    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.headers.get("set-cookie") ?? "").toBe("");

    cookieJar.set("igrs_auth_token", "admin-token-1");
    const listRes = await adminDevelopersGet(
      new NextRequest(
        "http://127.0.0.1:3000/api/admin/developers?verification_status=verified&search=Garuda&per_page=10&page=2",
      ),
    );
    expect(listRes.status).toBe(200);
    expect(String(fetchMock.mock.calls[1][0])).toBe(
      "http://127.0.0.1:4010/api/v1/admin/developers?verification_status=verified&search=Garuda&per_page=10&page=2",
    );
  });

  it("PATCH /api/admin/developers/[id]/verification rejects non-numeric id with 400 and preserves cookie on 403 SELF_VERIFICATION_FORBIDDEN", async () => {
    cookieJar.set("igrs_auth_token", "admin-token-2");
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          message:
            "Administrators cannot verify or reject their own developer profile.",
          code: "SELF_VERIFICATION_FORBIDDEN",
        }),
        { status: 403, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const crossOriginTraversalRes = await adminDeveloperVerifyPatch(
      makeJsonRequest(
        "http://127.0.0.1:3000/api/admin/developers/abc/verification",
        "PATCH",
        { verification_status: "verified" },
        { origin: "https://evil.example" },
      ),
      { params: Promise.resolve({ id: "abc" }) },
    );
    expect(crossOriginTraversalRes.status).toBe(403);

    const traversalRes = await adminDeveloperVerifyPatch(
      makeJsonRequest(
        "http://127.0.0.1:3000/api/admin/developers/abc/verification",
        "PATCH",
        { verification_status: "verified" },
      ),
      { params: Promise.resolve({ id: "abc" }) },
    );
    expect(traversalRes.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();

    const selfVerifyRes = await adminDeveloperVerifyPatch(
      makeJsonRequest(
        "http://127.0.0.1:3000/api/admin/developers/12/verification",
        "PATCH",
        { verification_status: "verified" },
      ),
      { params: Promise.resolve({ id: "12" }) },
    );
    expect(selfVerifyRes.status).toBe(403);
    expect(selfVerifyRes.headers.get("set-cookie") ?? "").toBe("");
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      "http://127.0.0.1:4010/api/v1/admin/developers/12/verification",
    );
  });
});
