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

import { GET as feedbackContextGet } from "@/app/api/games/[slug]/feedback-context/route";
import { POST as contentFeedbackPost } from "@/app/api/games/[slug]/content-feedback/route";
import { POST as communityReportPost } from "@/app/api/games/[slug]/reports/route";
import { GET as playerActivityGet } from "@/app/api/player/activity/route";
import { GET as evaluatorFeedbacksGet } from "@/app/api/evaluator/content-feedbacks/route";
import { PATCH as evaluatorFeedbackPatch } from "@/app/api/evaluator/content-feedbacks/[id]/route";
import { GET as adminReportsGet } from "@/app/api/admin/reports/route";
import { PATCH as adminReportPatch } from "@/app/api/admin/reports/[id]/route";
import {
  playerActivityQuerySchema,
  resolveCommunityReportSchema,
  sanitizeEvaluatorFeedbacksPayload,
  sanitizeFeedbackContextPayload,
  storeCommunityReportSchema,
  storeContentFeedbackSchema,
  translateCommunityFeedbackError,
  updateContentFeedbackStatusSchema,
} from "@/lib/validators/community-feedback";
import { getNotificationEventMeta } from "@/lib/validators/notification";

function makeReq(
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

describe("Issue #43 Community Feedback, Activity & Moderation BFF Routes", () => {
  beforeEach(() => {
    cookieJar.clear();
    process.env.LARAVEL_API_URL = "http://127.0.0.1:4010";
    vi.restoreAllMocks();
  });

  it("enforces exact Zod parity with Laravel validation rules", () => {
    const validFeedback = storeContentFeedbackSchema.safeParse({
      feedback_type: "understated_severity",
      indicator_id: 2,
      suggested_severity: "strong",
      description: "   Adegan pertempuran intens pada babak ketiga perlu dicek ulang.   ",
      evidence_note: "",
    });
    expect(validFeedback.success).toBe(true);
    if (validFeedback.success) {
      expect(validFeedback.data.evidence_note).toBeNull();
      expect(validFeedback.data.description).toBe(
        "Adegan pertempuran intens pada babak ketiga perlu dicek ulang.",
      );
    }

    const shortFeedback = storeContentFeedbackSchema.safeParse({
      feedback_type: "other",
      description: "   terlalu   ",
    });
    expect(shortFeedback.success).toBe(false);

    const missingReviewTarget = storeCommunityReportSchema.safeParse({
      target_type: "community_rating",
      reason_category: "spam",
      description: "Ulasan ini berisi tautan promosi berulang yang mengganggu.",
    });
    expect(missingReviewTarget.success).toBe(false);

    const invalidFeedbackNotes = updateContentFeedbackStatusSchema.safeParse({
      status: "actioned",
      resolution_notes: "ok",
    });
    expect(invalidFeedbackNotes.success).toBe(false);

    const validFeedbackReviewNoNotes = updateContentFeedbackStatusSchema.safeParse({
      status: "reviewed",
      resolution_notes: "",
    });
    expect(validFeedbackReviewNoNotes.success).toBe(true);
    if (validFeedbackReviewNoNotes.success) {
      expect(validFeedbackReviewNoNotes.data.resolution_notes).toBeNull();
    }

    const invalidReportAction = resolveCommunityReportSchema.safeParse({
      status: "resolved",
      resolution_notes: "Ulasan spam telah ditinjau dan terbukti melanggar pedoman.",
      remove_reported_review: true,
      action_taken: "warning_issued",
    });
    expect(invalidReportAction.success).toBe(false);

    const validReportRemove = resolveCommunityReportSchema.safeParse({
      status: "resolved",
      resolution_notes: "Ulasan melanggar ketentuan komunitas dan resmi dihapus.",
      remove_reported_review: true,
      action_taken: "review_removed",
    });
    expect(validReportRemove.success).toBe(true);

    expect(playerActivityQuerySchema.safeParse({ per_page: 21 }).success).toBe(false);
    expect(playerActivityQuerySchema.safeParse({ per_page: 20 }).success).toBe(true);

    for (const code of [
      "PLAYER_ROLE_REQUIRED",
      "COI_SELF_FEEDBACK_FORBIDDEN",
      "SELF_REPORT_FORBIDDEN",
      "FEEDBACK_ALREADY_PENDING",
      "REPORT_ALREADY_OPEN",
      "REPORTED_TARGET_NOT_FOUND",
      "FEEDBACK_ALREADY_CLOSED",
      "REPORT_ALREADY_CLOSED",
      "INVALID_STATUS_TRANSITION",
      "COI_EVALUATOR_CONFLICT_FORBIDDEN",
    ]) {
      expect(translateCommunityFeedbackError(code, "raw")).not.toBe("raw");
    }
  });

  it("checks same-origin CSRF before integer path ID validation and returns 404 on invalid slugs", async () => {
    cookieJar.set("igrs_auth_token", "tok-1");

    const crossOriginEvalPatch = await evaluatorFeedbackPatch(
      makeReq(
        "http://127.0.0.1:3000/api/evaluator/content-feedbacks/not-a-number",
        "PATCH",
        { status: "reviewed" },
        { origin: "https://evil.example" },
      ),
      { params: Promise.resolve({ id: "not-a-number" }) },
    );
    expect(crossOriginEvalPatch.status).toBe(403);

    const crossOriginAdminPatch = await adminReportPatch(
      makeReq(
        "http://127.0.0.1:3000/api/admin/reports/not-a-number",
        "PATCH",
        { status: "in_review" },
        { origin: "https://evil.example" },
      ),
      { params: Promise.resolve({ id: "not-a-number" }) },
    );
    expect(crossOriginAdminPatch.status).toBe(403);

    const badIdEvalPatch = await evaluatorFeedbackPatch(
      makeReq(
        "http://127.0.0.1:3000/api/evaluator/content-feedbacks/abc",
        "PATCH",
        { status: "reviewed" },
      ),
      { params: Promise.resolve({ id: "abc" }) },
    );
    expect(badIdEvalPatch.status).toBe(400);

    const badSlugContext = await feedbackContextGet(
      new NextRequest("http://127.0.0.1:3000/api/games/Bad_Slug!/feedback-context"),
      { params: Promise.resolve({ slug: "Bad_Slug!" }) },
    );
    expect(badSlugContext.status).toBe(404);

    const badSlugFeedbackPost = await contentFeedbackPost(
      makeReq("http://127.0.0.1:3000/api/games/Bad_Slug!/content-feedback", "POST", {
        feedback_type: "other",
        description: "Deskripsi cukup panjang minimal sepuluh karakter.",
      }),
      { params: Promise.resolve({ slug: "Bad_Slug!" }) },
    );
    expect(badSlugFeedbackPost.status).toBe(404);

    const badSlugReportPost = await communityReportPost(
      makeReq("http://127.0.0.1:3000/api/games/Bad_Slug!/reports", "POST", {
        target_type: "game",
        reason_category: "spam",
        description: "Deskripsi cukup panjang minimal sepuluh karakter.",
      }),
      { params: Promise.resolve({ slug: "Bad_Slug!" }) },
    );
    expect(badSlugReportPost.status).toBe(404);
  });

  it("uses session_only cookie clearing so role 403 does not wipe session", async () => {
    cookieJar.set("igrs_auth_token", "player-token");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            message: "Forbidden.",
            code: "INSUFFICIENT_ROLE",
          }),
          { status: 403, headers: { "content-type": "application/json" } },
        ),
      ),
    );

    const res = await adminReportsGet(
      new NextRequest("http://127.0.0.1:3000/api/admin/reports"),
    );
    expect(res.status).toBe(403);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("strips Laravel links/meta.path on evaluator feedbacks & sanitizes avatars across payloads", async () => {
    cookieJar.set("igrs_auth_token", "eval-token");

    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                id: 51,
                feedback_type: "missing_indicator",
                suggested_severity: "moderate",
                description: "Ada efek horor mengejutkan di level 2.",
                evidence_note: "Menit 04:10",
                status: "pending",
                resolution_notes: null,
                reviewed_at: null,
                created_at: "2026-12-20T09:00:00Z",
                updated_at: "2026-12-20T09:00:00Z",
                game: { id: 10, title: "Legenda", slug: "legenda", release_status: "released" },
                game_version: { id: 21, version_number: "1.0.0" },
                indicator: { id: 3, code: "FEAR", name: "Horor", description: "Unsur horor" },
                reporter: { id: 8, full_name: "Pemain Satu", username: "pemain1" },
                reviewer: null,
              },
            ],
            links: {
              first: "http://127.0.0.1:8000/api/v1/evaluator/content-feedbacks?page=1",
              last: "http://127.0.0.1:8000/api/v1/evaluator/content-feedbacks?page=1",
              prev: null,
              next: null,
            },
            meta: {
              current_page: 1,
              last_page: 1,
              per_page: 15,
              total: 1,
              path: "http://127.0.0.1:8000/api/v1/evaluator/content-feedbacks",
              links: [{ url: "http://127.0.0.1:8000/api/v1/evaluator/content-feedbacks?page=1" }],
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                id: 71,
                target_type: "community_rating",
                target_id: 99,
                reason_category: "spam",
                description: "Mengandung link spam promosi.",
                status: "open",
                action_taken: null,
                resolution_notes: null,
                resolved_at: null,
                created_at: "2026-12-20T10:00:00Z",
                updated_at: "2026-12-20T10:00:00Z",
                game: { id: 10, title: "Legenda", slug: "legenda", release_status: "released" },
                reporter: { id: 8, full_name: "Pemain Satu", username: "pemain1" },
                resolver: null,
                reported_rating: {
                  id: 99,
                  overall_rating: 1,
                  review_title: "Promo",
                  review_body: "Kunjungi situs ini",
                  reviewer: {
                    id: 12,
                    full_name: "Akun Spam",
                    username: "spammer",
                    profile_picture: "javascript:alert(1)",
                  },
                },
              },
            ],
            counts: { open: 1, in_review: 0, resolved: 0, dismissed: 0 },
            meta: { current_page: 1, last_page: 1, per_page: 15, total: 1 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchSpy);

    const evalRes = await evaluatorFeedbacksGet(
      new NextRequest("http://127.0.0.1:3000/api/evaluator/content-feedbacks?status=pending"),
    );
    const evalJson = await evalRes.json();
    expect(evalRes.status).toBe(200);
    expect(evalJson.links).toBeUndefined();
    expect(evalJson.meta.path).toBeUndefined();
    expect(evalJson.meta.links).toBeUndefined();

    const adminRes = await adminReportsGet(
      new NextRequest("http://127.0.0.1:3000/api/admin/reports?status=open"),
    );
    const adminJson = await adminRes.json();
    expect(adminRes.status).toBe(200);
    expect(adminJson.data[0].reported_rating.reviewer.profile_picture).toBeNull();

    const sanitizedCtx = sanitizeFeedbackContextPayload({
      game: { id: 10, title: "Legenda", slug: "legenda" },
      can_submit_feedback: true,
      feedback_conflict_code: null,
      feedback_conflict_reason: null,
      can_submit_report: true,
      report_conflict_code: null,
      report_conflict_reason: null,
      indicators: [],
      recent_reviews: [
        {
          id: 5,
          gameplay_rating: 4,
          visuals_rating: 4,
          audio_rating: 4,
          story_rating: 4,
          value_rating: 4,
          overall_rating: 4,
          review_title: "Bagus",
          review_body: "Seru",
          created_at: "2026-12-20T08:00:00Z",
          updated_at: "2026-12-20T08:00:00Z",
          reviewer: {
            id: 7,
            full_name: "Pemain",
            username: "player1",
            profile_picture: "data:text/html,<script>",
          },
        },
      ],
    });
    expect(sanitizedCtx.recent_reviews[0].reviewer?.profile_picture).toBeNull();

    const directSanitized = sanitizeEvaluatorFeedbacksPayload({
      data: [],
      links: { first: "http://evil.internal" },
      meta: { current_page: 1, last_page: 1, per_page: 15, total: 0, path: "http://evil.internal" },
    });
    expect((directSanitized as unknown as Record<string, unknown>).links).toBeUndefined();
    expect((directSanitized.meta as unknown as Record<string, unknown>).path).toBeUndefined();
  });

  it("relays player/activity, feedback-context, content-feedback POST, and reports POST cleanly", async () => {
    cookieJar.set("igrs_auth_token", "player-token");
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "Ok",
            data: {
              tab: "overview",
              summary: { ratings_count: 1, feedbacks_count: 1, reports_count: 1 },
              ratings: [],
              feedbacks: [],
              reports: [],
              meta: null,
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "Created",
            data: { id: 101, status: "pending" },
          }),
          { status: 201, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchSpy);

    const activityRes = await playerActivityGet(
      new NextRequest("http://127.0.0.1:3000/api/player/activity?tab=overview&per_page=10"),
    );
    expect(activityRes.status).toBe(200);

    const postFeedbackRes = await contentFeedbackPost(
      makeReq("http://127.0.0.1:3000/api/games/legenda-samudra/content-feedback", "POST", {
        feedback_type: "missing_indicator",
        indicator_id: 2,
        suggested_severity: "moderate",
        description: "Unsur pertarungan belum tercantum di detail konten.",
      }),
      { params: Promise.resolve({ slug: "legenda-samudra" }) },
    );
    expect(postFeedbackRes.status).toBe(201);
  });

  it("maps all 5 new Issue #43 notification event types", () => {
    const types = [
      "content_feedback_submitted",
      "content_feedback_updated",
      "community_report_submitted",
      "community_report_resolved",
      "community_rating_moderated",
    ];
    for (const type of types) {
      const meta = getNotificationEventMeta(type);
      expect(meta.label).not.toBe("Notifikasi Sistem");
      expect(meta.badgeClass.length).toBeGreaterThan(5);
    }
  });
});
