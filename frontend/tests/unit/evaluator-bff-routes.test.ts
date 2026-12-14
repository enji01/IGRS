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

import { GET as queueGet } from "@/app/api/evaluator/queue/route";
import { GET as reviewGet } from "@/app/api/evaluator/reviews/[id]/route";
import { POST as reviewStartPost } from "@/app/api/evaluator/reviews/[id]/start/route";
import { PUT as assessmentPut } from "@/app/api/evaluator/reviews/[id]/assessment/route";
import { POST as decisionPost } from "@/app/api/evaluator/reviews/[id]/decision/route";
import { POST as aiRetryPost } from "@/app/api/submissions/[id]/ai-retry/route";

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

describe("Issue #19 Evaluator BFF Route Handlers", () => {
  beforeEach(() => {
    cookieJar.clear();
    process.env.LARAVEL_API_URL = "http://127.0.0.1:4010";
    vi.restoreAllMocks();
  });

  it("enforces query validation on queue and numeric id guard across routes", async () => {
    cookieJar.set("igrs_auth_token", "eval-token");

    const badPerPage = await queueGet(
      new NextRequest("http://127.0.0.1:3000/api/evaluator/queue?per_page=51"),
    );
    expect(badPerPage.status).toBe(422);

    const badId = await reviewGet(
      new NextRequest("http://127.0.0.1:3000/api/evaluator/reviews/abc"),
      { params: Promise.resolve({ id: "abc" }) },
    );
    expect(badId.status).toBe(400);
  });

  it("allows bodyless POST start & ai-retry with same-origin check and rewrites asset stream URLs", async () => {
    cookieJar.set("igrs_auth_token", "eval-token");

    const crossOrigin = await reviewStartPost(
      makeJsonReq("http://127.0.0.1:3000/api/evaluator/reviews/12/start", "POST", undefined, {
        origin: "https://evil.example",
      }),
      { params: Promise.resolve({ id: "12" }) },
    );
    expect(crossOrigin.status).toBe(403);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 12,
              status: "under_evaluation",
              assets: [
                {
                  id: 77,
                  submission_id: 12,
                  asset_type: "gameplay_video",
                  visibility: "private",
                  original_filename: "play.mp4",
                  mime_type: "video/mp4",
                  file_size_bytes: 5000,
                  sort_order: 0,
                  stream_url: "http://127.0.0.1:4010/api/v1/assets/77",
                },
              ],
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "Cooldown",
            code: "AI_RETRY_COOLDOWN",
          }),
          { status: 429, headers: { "content-type": "application/json", "Retry-After": "45" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const startRes = await reviewStartPost(
      makeJsonReq("http://127.0.0.1:3000/api/evaluator/reviews/12/start", "POST"),
      { params: Promise.resolve({ id: "12" }) },
    );
    expect(startRes.status).toBe(200);
    const startJson = (await startRes.json()) as {
      data: { assets: Array<{ stream_url: string }> };
    };
    expect(startJson.data.assets[0].stream_url).toBe("/api/assets/77");

    const retryRes = await aiRetryPost(
      makeJsonReq("http://127.0.0.1:3000/api/submissions/12/ai-retry", "POST"),
      { params: Promise.resolve({ id: "12" }) },
    );
    expect(retryRes.status).toBe(429);
    expect(retryRes.headers.get("retry-after")).toBe("45");
  });

  it("handles malformed JSON on PUT assessment and rewrites assets on POST decision", async () => {
    cookieJar.set("igrs_auth_token", "eval-token");

    const invalidJsonReq = new NextRequest(
      "http://127.0.0.1:3000/api/evaluator/reviews/12/assessment",
      {
        method: "PUT",
        headers: {
          host: "127.0.0.1:3000",
          origin: "http://127.0.0.1:3000",
          "content-type": "application/json",
        },
        body: "{broken-json",
      },
    );
    const badJsonRes = await assessmentPut(invalidJsonReq, {
      params: Promise.resolve({ id: "12" }),
    });
    expect(badJsonRes.status).toBe(400);

    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            submission: {
              id: 12,
              status: "approved",
              assets: [
                {
                  id: 88,
                  submission_id: 12,
                  asset_type: "screenshot",
                  visibility: "private",
                  original_filename: "shot.png",
                  mime_type: "image/png",
                  file_size_bytes: 2048,
                  sort_order: 0,
                  stream_url: "http://127.0.0.1:4010/api/v1/assets/88",
                },
              ],
            },
            evaluation: { id: 5, submission_id: 12, evaluator_id: 3, details: [] },
            decision: { id: 9, submission_id: 12, decision: "approved" },
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const decisionRes = await decisionPost(
      makeJsonReq("http://127.0.0.1:3000/api/evaluator/reviews/12/decision", "POST", {
        decision: "approved",
        age_category_id: 4,
        decision_reason: "Seluruh bukti visual telah diperiksa oleh evaluator.",
      }),
      { params: Promise.resolve({ id: "12" }) },
    );
    expect(decisionRes.status).toBe(200);
    const body = (await decisionRes.json()) as {
      data: { submission: { assets: Array<{ stream_url: string }> } };
    };
    expect(body.data.submission.assets[0].stream_url).toBe("/api/assets/88");
  });
});
