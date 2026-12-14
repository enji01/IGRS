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

import { GET as dashboardGet } from "@/app/api/developer/dashboard/route";
import { GET as trackerGet } from "@/app/api/developer/submissions/[id]/tracker/route";
import { PATCH as notificationReadPatch } from "@/app/api/notifications/[id]/read/route";
import { POST as notificationsReadAllPost } from "@/app/api/notifications/read-all/route";
import { GET as notificationsGet } from "@/app/api/notifications/route";

function makeReq(
  url: string,
  method: string,
  headers: Record<string, string> = {},
): NextRequest {
  return new NextRequest(url, {
    method,
    headers: {
      host: "127.0.0.1:3000",
      origin: "http://127.0.0.1:3000",
      ...headers,
    },
  });
}

describe("Issue #27 Notifications, Dashboard & Tracker BFF Routes", () => {
  beforeEach(() => {
    cookieJar.clear();
    process.env.LARAVEL_API_URL = "http://127.0.0.1:4010";
    vi.restoreAllMocks();
  });

  it("enforces auth, query validation (page/unread_only/per_page), and parameter guards", async () => {
    const unauth = await notificationsGet(
      new NextRequest("http://127.0.0.1:3000/api/notifications"),
    );
    expect(unauth.status).toBe(401);

    cookieJar.set("igrs_auth_token", "user-token");

    const badUnread = await notificationsGet(
      new NextRequest("http://127.0.0.1:3000/api/notifications?unread_only=banana"),
    );
    expect(badUnread.status).toBe(422);

    const badPerPage = await notificationsGet(
      new NextRequest("http://127.0.0.1:3000/api/notifications?per_page=51"),
    );
    expect(badPerPage.status).toBe(422);

    const badPage = await notificationsGet(
      new NextRequest("http://127.0.0.1:3000/api/notifications?page=0"),
    );
    expect(badPage.status).toBe(422);

    const badNotifId = await notificationReadPatch(
      makeReq("http://127.0.0.1:3000/api/notifications/abc/read", "PATCH"),
      { params: Promise.resolve({ id: "abc" }) },
    );
    expect(badNotifId.status).toBe(400);

    const badTrackerId = await trackerGet(
      new NextRequest("http://127.0.0.1:3000/api/developer/submissions/abc/tracker"),
      { params: Promise.resolve({ id: "abc" }) },
    );
    expect(badTrackerId.status).toBe(400);
  });

  it("forwards page, unread_only, and per_page safely and allows bodyless same-origin read mutations", async () => {
    cookieJar.set("igrs_auth_token", "user-token");

    const crossOriginRead = await notificationReadPatch(
      makeReq("http://127.0.0.1:3000/api/notifications/7/read", "PATCH", {
        origin: "https://evil.example",
      }),
      { params: Promise.resolve({ id: "7" }) },
    );
    expect(crossOriginRead.status).toBe(403);

    const crossOriginAll = await notificationsReadAllPost(
      makeReq("http://127.0.0.1:3000/api/notifications/read-all", "POST", {
        origin: "https://evil.example",
      }),
    );
    expect(crossOriginAll.status).toBe(403);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [],
            meta: { current_page: 2, last_page: 3, per_page: 10, total: 25, unread_count: 4 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ message: "Marked read", data: { id: 7, is_read: true } }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ message: "All read", data: { updated_count: 3, unread_count: 0 } }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const listRes = await notificationsGet(
      new NextRequest(
        "http://127.0.0.1:3000/api/notifications?page=2&unread_only=true&per_page=10",
      ),
    );
    expect(listRes.status).toBe(200);
    expect(listRes.headers.get("cache-control")).toContain("no-store");
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      "http://127.0.0.1:4010/api/v1/notifications?unread_only=true&page=2&per_page=10",
    );

    const readRes = await notificationReadPatch(
      makeReq("http://127.0.0.1:3000/api/notifications/7/read", "PATCH"),
      { params: Promise.resolve({ id: "7" }) },
    );
    expect(readRes.status).toBe(200);
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      "http://127.0.0.1:4010/api/v1/notifications/7/read",
    );

    const readAllRes = await notificationsReadAllPost(
      makeReq("http://127.0.0.1:3000/api/notifications/read-all", "POST"),
    );
    expect(readAllRes.status).toBe(200);
    expect(fetchMock.mock.calls[2]?.[0]).toBe(
      "http://127.0.0.1:4010/api/v1/notifications/read-all",
    );
  });

  it("rewrites submission private asset URLs in tracker proxy and clears cookie on suspended session", async () => {
    cookieJar.set("igrs_auth_token", "dev-token");

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "Tracker ok",
            data: {
              submission: {
                id: 14,
                game_version_id: 4,
                parent_submission_id: null,
                submitted_by: 9,
                attempt_number: 1,
                status: "waiting_for_review",
                submitted_at: "2026-12-14T10:00:00Z",
                created_at: "2026-12-14T09:00:00Z",
                updated_at: "2026-12-14T10:00:00Z",
                assets: [
                  {
                    id: 99,
                    submission_id: 14,
                    asset_type: "cover",
                    visibility: "private",
                    original_filename: "cover.png",
                    mime_type: "image/png",
                    file_size_bytes: 1200,
                    sort_order: 0,
                    stream_url: "http://127.0.0.1:4010/api/v1/assets/99",
                  },
                ],
              },
              ai_result: null,
              latest_ai_job: null,
              decision_history: [],
              audit_timeline: [],
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "Account suspended",
            code: "ACCOUNT_SUSPENDED",
          }),
          { status: 403, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const trackerRes = await trackerGet(
      new NextRequest("http://127.0.0.1:3000/api/developer/submissions/14/tracker"),
      { params: Promise.resolve({ id: "14" }) },
    );
    expect(trackerRes.status).toBe(200);
    const trackerBody = (await trackerRes.json()) as {
      data: { submission: { assets: Array<{ stream_url: string }> } };
    };
    expect(trackerBody.data.submission.assets[0]?.stream_url).toBe("/api/assets/99");

    const dashRes = await dashboardGet(
      new NextRequest("http://127.0.0.1:3000/api/developer/dashboard"),
    );
    expect(dashRes.status).toBe(403);
    expect(dashRes.headers.get("set-cookie")).toContain("igrs_auth_token=");
  });
});
