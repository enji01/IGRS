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

import { GET as gameDetailGet } from "@/app/api/developer/games/[id]/route";
import { POST as createVersionPost } from "@/app/api/developer/games/[id]/versions/route";
import { PATCH as releaseStatusPatch } from "@/app/api/developer/games/[id]/release-status/route";
import { POST as createRevisionPost } from "@/app/api/developer/submissions/[id]/revisions/route";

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

describe("Issue #23 Version & Revision BFF Route Handlers", () => {
  beforeEach(() => {
    cookieJar.clear();
    process.env.LARAVEL_API_URL = "http://127.0.0.1:4010";
    vi.restoreAllMocks();
  });

  it("validates numeric params, same-origin mutations, and authentication", async () => {
    const unauth = await gameDetailGet(
      new NextRequest("http://127.0.0.1:3000/api/developer/games/10"),
      { params: Promise.resolve({ id: "10" }) },
    );
    expect(unauth.status).toBe(401);

    cookieJar.set("igrs_auth_token", "dev-token");
    const badId = await gameDetailGet(
      new NextRequest("http://127.0.0.1:3000/api/developer/games/abc"),
      { params: Promise.resolve({ id: "abc" }) },
    );
    expect(badId.status).toBe(400);

    const crossOriginRevision = await createRevisionPost(
      makeJsonReq("http://127.0.0.1:3000/api/developer/submissions/55/revisions", "POST", undefined, {
        origin: "https://evil.example",
      }),
      { params: Promise.resolve({ id: "55" }) },
    );
    expect(crossOriginRevision.status).toBe(403);
  });

  it("validates Zod payload on POST versions and PATCH release-status and rewrites asset URLs", async () => {
    cookieJar.set("igrs_auth_token", "dev-token");

    const invalidVersion = await createVersionPost(
      makeJsonReq("http://127.0.0.1:3000/api/developer/games/10/versions", "POST", {
        version_number: "2.0.0",
        update_type: "initial_release",
        changelog: "Not allowed here",
      }),
      { params: Promise.resolve({ id: "10" }) },
    );
    expect(invalidVersion.status).toBe(422);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "Version draft created.",
            data: {
              id: 71,
              status: "draft",
              assets: [
                {
                  id: 301,
                  submission_id: 71,
                  asset_type: "cover",
                  visibility: "private",
                  original_filename: "cover.png",
                  mime_type: "image/png",
                  file_size_bytes: 1024,
                  sort_order: 0,
                  stream_url: "http://127.0.0.1:4010/api/v1/assets/301",
                },
              ],
            },
          }),
          { status: 201, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "Release status updated.",
            data: { id: 10, release_status: "released", release_date: "2026-12-14" },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const versionRes = await createVersionPost(
      makeJsonReq("http://127.0.0.1:3000/api/developer/games/10/versions", "POST", {
        version_number: "1.0.1",
        update_type: "minor_patch",
        changelog: "Memperbaiki bug crash pada layar awal game.",
      }),
      { params: Promise.resolve({ id: "10" }) },
    );
    expect(versionRes.status).toBe(201);
    const versionJson = (await versionRes.json()) as {
      data: { assets: Array<{ stream_url: string }> };
    };
    expect(versionJson.data.assets[0].stream_url).toBe("/api/assets/301");

    const releaseRes = await releaseStatusPatch(
      makeJsonReq("http://127.0.0.1:3000/api/developer/games/10/release-status", "PATCH", {
        release_status: "released",
      }),
      { params: Promise.resolve({ id: "10" }) },
    );
    expect(releaseRes.status).toBe(200);
  });
});
