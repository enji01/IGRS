// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const cookieJar = new Map<string, string>();
const mockCookieStore = {
  get: vi.fn((name: string) => {
    const value = cookieJar.get(name);
    return value !== undefined ? { name, value } : undefined;
  }),
  set: vi.fn(),
  delete: vi.fn(),
};

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => mockCookieStore),
}));

import { GET as assetStreamGet } from "@/app/api/assets/[id]/route";
import { GET as taxonomiesGet } from "@/app/api/developer/taxonomies/route";
import {
  GET as gamesGet,
  POST as gamesPost,
} from "@/app/api/developer/games/route";
import {
  DELETE as submissionDelete,
  GET as submissionGet,
  PATCH as submissionPatch,
} from "@/app/api/developer/submissions/[id]/route";
import { POST as submissionAssetPost } from "@/app/api/developer/submissions/[id]/assets/route";
import { DELETE as submissionAssetDelete } from "@/app/api/developer/submissions/[id]/assets/[assetId]/route";
import { PUT as declarationPut } from "@/app/api/developer/submissions/[id]/declaration/route";
import { POST as submissionSubmitPost } from "@/app/api/developer/submissions/[id]/submit/route";

function makeJsonReq(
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
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("Issue #13 Submission & Asset Proxy BFF Route Handlers", () => {
  beforeEach(() => {
    cookieJar.clear();
    process.env.LARAVEL_API_URL = "http://127.0.0.1:4010";
    vi.restoreAllMocks();
  });

  it("GET /api/developer/games omits 'all' status filter and forwards valid params", async () => {
    cookieJar.set("igrs_auth_token", "dev-token-1");
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: [],
          links: { first: null, last: null, prev: null, next: null },
          meta: { current_page: 1, last_page: 1, per_page: 15, total: 0 },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await gamesGet(
      new NextRequest(
        "http://127.0.0.1:3000/api/developer/games?status=all&page=2",
      ),
    );
    expect(response.status).toBe(200);
    expect(fetchMock.mock.calls[0][0]).toBe(
      "http://127.0.0.1:4010/api/v1/developer/games?page=2",
    );

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "OK",
            data: { genres: [], platforms: [], classification_indicators: [] },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      ),
    );
    const taxRes = await taxonomiesGet(
      new NextRequest("http://127.0.0.1:3000/api/developer/taxonomies"),
    );
    expect(taxRes.status).toBe(200);
  });

  it("POST /api/developer/games and GET /submissions/[id] rewrite stream_url to /api/assets/[id]", async () => {
    cookieJar.set("igrs_auth_token", "dev-token-1");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "OK",
            data: {
              id: 10,
              status: "draft",
              assets: [
                {
                  id: 55,
                  submission_id: 10,
                  asset_type: "cover",
                  visibility: "private",
                  original_filename: "cover.png",
                  mime_type: "image/png",
                  file_size_bytes: 1234,
                  sort_order: 0,
                  stream_url: "http://127.0.0.1:8000/api/v1/assets/55",
                },
              ],
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      ),
    );

    const res = await submissionGet(
      new NextRequest("http://127.0.0.1:3000/api/developer/submissions/10"),
      { params: Promise.resolve({ id: "10" }) },
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.assets[0].stream_url).toBe("/api/assets/55");

    const badPost = await gamesPost(
      makeJsonReq("http://127.0.0.1:3000/api/developer/games", "POST", {
        title: "X",
      }),
    );
    expect(badPost.status).toBe(422);
  });

  it("supports bodyless POST /submit and DELETE without 415 and preserves session on 403 DEVELOPER_NOT_VERIFIED", async () => {
    cookieJar.set("igrs_auth_token", "pending-token");
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              message: "Only verified developer studios may submit.",
              code: "DEVELOPER_NOT_VERIFIED",
            }),
            { status: 403, headers: { "content-type": "application/json" } },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ message: "Submission draft permanently deleted." }),
            { status: 200, headers: { "content-type": "application/json" } },
          ),
        ),
    );

    const submitRes = await submissionSubmitPost(
      makeJsonReq(
        "http://127.0.0.1:3000/api/developer/submissions/10/submit",
        "POST",
      ),
      { params: Promise.resolve({ id: "10" }) },
    );
    expect(submitRes.status).toBe(403);
    expect(submitRes.headers.get("set-cookie") ?? "").toBe("");

    const delRes = await submissionDelete(
      makeJsonReq(
        "http://127.0.0.1:3000/api/developer/submissions/10",
        "DELETE",
      ),
      { params: Promise.resolve({ id: "10" }) },
    );
    expect(delRes.status).toBe(200);
  });

  it("POST /assets validates multipart guards, blocks SVG/oversize, forwards FormData, and rewrites stream_url", async () => {
    cookieJar.set("igrs_auth_token", "dev-token-1");

    const hugeReq = new NextRequest(
      "http://127.0.0.1:3000/api/developer/submissions/10/assets",
      {
        method: "POST",
        headers: {
          host: "127.0.0.1:3000",
          origin: "http://127.0.0.1:3000",
          "content-type": "multipart/form-data; boundary=---test",
          "content-length": String(60 * 1024 * 1024),
        },
        body: "dummy",
      },
    );
    const hugeRes = await submissionAssetPost(hugeReq, {
      params: Promise.resolve({ id: "10" }),
    });
    expect(hugeRes.status).toBe(413);

    const svgForm = new FormData();
    svgForm.append("asset_type", "cover");
    svgForm.append(
      "file",
      new File(["<svg></svg>"], "evil.svg", { type: "image/svg+xml" }),
    );
    const svgRes = await submissionAssetPost(
      new NextRequest(
        "http://127.0.0.1:3000/api/developer/submissions/10/assets",
        {
          method: "POST",
          headers: {
            host: "127.0.0.1:3000",
            origin: "http://127.0.0.1:3000",
          },
          body: svgForm,
        },
      ),
      { params: Promise.resolve({ id: "10" }) },
    );
    expect(svgRes.status).toBe(422);

    const validForm = new FormData();
    validForm.append("asset_type", "cover");
    validForm.append(
      "file",
      new File(["pngbytes"], "cover.png", { type: "image/png" }),
    );
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          message: "Asset uploaded.",
          data: {
            id: 77,
            submission_id: 10,
            asset_type: "cover",
            visibility: "private",
            original_filename: "cover.png",
            mime_type: "image/png",
            file_size_bytes: 8,
            sort_order: 0,
            stream_url: "http://127.0.0.1:8000/api/v1/assets/77",
          },
        }),
        { status: 201, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const okRes = await submissionAssetPost(
      new NextRequest(
        "http://127.0.0.1:3000/api/developer/submissions/10/assets",
        {
          method: "POST",
          headers: {
            host: "127.0.0.1:3000",
            origin: "http://127.0.0.1:3000",
          },
          body: validForm,
        },
      ),
      { params: Promise.resolve({ id: "10" }) },
    );
    expect(okRes.status).toBe(201);
    const payload = await okRes.json();
    expect(payload.data.stream_url).toBe("/api/assets/77");

    // Delete asset & Patch & Declaration param guards
    const badDel = await submissionAssetDelete(
      makeJsonReq(
        "http://127.0.0.1:3000/api/developer/submissions/10/assets/abc",
        "DELETE",
      ),
      { params: Promise.resolve({ id: "10", assetId: "abc" }) },
    );
    expect(badDel.status).toBe(400);

    const badPatch = await submissionPatch(
      makeJsonReq(
        "http://127.0.0.1:3000/api/developer/submissions/10",
        "PATCH",
        {},
      ),
      { params: Promise.resolve({ id: "10" }) },
    );
    expect(badPatch.status).toBe(422);

    const badDecl = await declarationPut(
      makeJsonReq(
        "http://127.0.0.1:3000/api/developer/submissions/10/declaration",
        "PUT",
        { confirmed_accurate: false, details: [] },
      ),
      { params: Promise.resolve({ id: "10" }) },
    );
    expect(badDecl.status).toBe(422);
  });

  it("GET /api/assets/[id] enforces Range validation, strict MIME allowlist with CSP, and safe error relay", async () => {
    cookieJar.set("igrs_auth_token", "dev-token-1");

    const badRange = await assetStreamGet(
      new NextRequest("http://127.0.0.1:3000/api/assets/55", {
        headers: { range: "bytes=evil-injection" },
      }),
      { params: Promise.resolve({ id: "55" }) },
    );
    expect(badRange.status).toBe(416);

    const dashRange = await assetStreamGet(
      new NextRequest("http://127.0.0.1:3000/api/assets/55", {
        headers: { range: "bytes=-" },
      }),
      { params: Promise.resolve({ id: "55" }) },
    );
    expect(dashRange.status).toBe(416);

    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        // 1. Valid 206 Range image/png stream
        .mockResolvedValueOnce(
          new Response(new Uint8Array([137, 80, 78, 71]), {
            status: 206,
            headers: {
              "content-type": "image/png",
              "content-range": "bytes 0-3/100",
              "accept-ranges": "bytes",
            },
          }),
        )
        // 2. Unexpected active HTML/SVG content forced to attachment + octet-stream
        .mockResolvedValueOnce(
          new Response("<script>alert(1)</script>", {
            status: 200,
            headers: { "content-type": "text/html; charset=utf-8" },
          }),
        )
        // 3. 403 ASSET_ACCESS_FORBIDDEN relayed safely without inline or clearing cookie
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              message: "Forbidden.",
              code: "ASSET_ACCESS_FORBIDDEN",
            }),
            { status: 403, headers: { "content-type": "application/json" } },
          ),
        ),
    );

    const rangeRes = await assetStreamGet(
      new NextRequest("http://127.0.0.1:3000/api/assets/55", {
        headers: { range: "bytes=0-3" },
      }),
      { params: Promise.resolve({ id: "55" }) },
    );
    expect(rangeRes.status).toBe(206);
    expect(rangeRes.headers.get("content-security-policy")).toBe(
      "default-src 'none'",
    );
    expect(rangeRes.headers.get("x-content-type-options")).toBe("nosniff");
    expect(rangeRes.headers.get("vary")).toBe("Cookie");
    expect(rangeRes.headers.get("cache-control")).toContain("no-store");

    const htmlRes = await assetStreamGet(
      new NextRequest("http://127.0.0.1:3000/api/assets/55"),
      { params: Promise.resolve({ id: "55" }) },
    );
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers.get("content-type")).toBe(
      "application/octet-stream",
    );
    expect(htmlRes.headers.get("content-disposition")).toBe("attachment");

    const forbiddenRes = await assetStreamGet(
      new NextRequest("http://127.0.0.1:3000/api/assets/55"),
      { params: Promise.resolve({ id: "55" }) },
    );
    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.headers.get("set-cookie") ?? "").toBe("");
  });
});
