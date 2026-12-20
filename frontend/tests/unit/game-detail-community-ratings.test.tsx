import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GameDetailView } from "@/components/public/GameDetailView";
import { PublicGameCard } from "@/components/public/PublicGameCard";
import {
  DELETE as deleteRatingRoute,
  PUT as putRatingRoute,
} from "@/app/api/games/[slug]/community-rating/route";
import { GET as getMeRatingRoute } from "@/app/api/games/[slug]/community-rating/me/route";
import { GET as getPublicReviewsRoute } from "@/app/api/public/games/[slug]/reviews/route";
import {
  buildPublicAssetProxyUrl,
  sanitizePublicGameDetailPayload,
  sanitizePublicReviewsPayload,
  upsertCommunityRatingSchema,
  type PublicGameDetail,
  type PublicReviewsResponse,
} from "@/lib/validators/public-catalog";

const mockCallLaravelApi = vi.fn();
vi.mock("@/lib/laravel-client", () => ({
  callLaravelApi: (...args: unknown[]) => mockCallLaravelApi(...args),
}));

const mockCookieGet = vi.fn();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => mockCookieGet(name),
  }),
}));

const SAMPLE_DETAIL: PublicGameDetail = {
  id: 10,
  title: "Legenda Samudra",
  slug: "legenda-samudra",
  description: "Petualangan bahari Nusantara yang mendalam.",
  publisher_name: "Nusantara Interactive",
  game_mode: "single_player",
  primary_language: "Indonesian",
  release_status: "released",
  release_date: "2026-12-01",
  studio: { id: 3, studio_name: "Samudra Studio", country: "ID" },
  official_age_category: {
    id: 4,
    code: "13+",
    name: "Usia 13+",
    min_age: 13,
    description: "Cocok untuk usia 13 tahun ke atas.",
    sort_order: 4,
  },
  published_version: {
    id: 21,
    version_number: "1.0.0",
    update_type: "initial_release",
    changelog: "Rilis perdana versi publik.",
    published_at: "2026-12-01T10:00:00+00:00",
  },
  version_history: [
    {
      id: 21,
      version_number: "1.0.0",
      update_type: "initial_release",
      changelog: "Rilis perdana versi publik.",
      is_published_version: true,
      published_at: "2026-12-01T10:00:00+00:00",
    },
  ],
  genres: [{ id: 1, slug: "adventure", name: "Adventure" }],
  platforms: [{ id: 1, slug: "pc", name: "PC" }],
  cover_asset_id: 501,
  cover_url: "/api/public/assets/501",
  screenshots: [
    {
      id: 502,
      original_filename: "shot-1.png",
      sort_order: 1,
      image_url: "/api/public/assets/502",
    },
    {
      id: 503,
      original_filename: "shot-2.png",
      sort_order: 2,
      image_url: "/api/public/assets/503",
    },
  ],
  official_content_indicators: [
    {
      indicator: {
        id: 2,
        code: "FANTASY_VIOLENCE",
        name: "Kekerasan Fantasi",
        description: "Pertarungan pedang bergaya fantasi tanpa darah realistis.",
      },
      severity: "mild",
    },
  ],
  community_rating_summary: {
    total_ratings: 1,
    overall_average: 4.4,
    aspects: {
      gameplay: 5,
      visuals: 4,
      audio: 4,
      story: 5,
      value: 4,
    },
    distribution: { "5": 0, "4": 1, "3": 0, "2": 0, "1": 0 },
  },
};

const EMPTY_REVIEWS: PublicReviewsResponse = {
  data: [
    {
      id: 1,
      gameplay_rating: 5,
      visuals_rating: 4,
      audio_rating: 4,
      story_rating: 5,
      value_rating: 4,
      overall_rating: 4.4,
      review_title: "Seru Sekali",
      review_body: "Dunia lautnya sangat hidup dan menantang.",
      created_at: "2026-12-10T10:00:00+00:00",
      updated_at: "2026-12-10T10:00:00+00:00",
      reviewer: {
        id: 99,
        full_name: "Budi Santoso",
        username: "budi_s",
        profile_picture: null,
      },
    },
  ],
  links: { first: null, last: null, prev: null, next: null },
  meta: { current_page: 1, last_page: 1, per_page: 10, total: 1 },
};

describe("Issue #39 Game Detail & Community Rating Validators + Sanitization", () => {
  it("enforces review_title 3..150 + required_with review_body 10..2000 and normalizes blanks to null", () => {
    const validScoreOnly = upsertCommunityRatingSchema.safeParse({
      gameplay_rating: 5,
      visuals_rating: 4,
      audio_rating: 4,
      story_rating: 5,
      value_rating: 4,
      review_title: "   ",
      review_body: "",
    });
    expect(validScoreOnly.success).toBe(true);
    if (validScoreOnly.success) {
      expect(validScoreOnly.data.review_title).toBeNull();
      expect(validScoreOnly.data.review_body).toBeNull();
    }

    const titleWithoutBody = upsertCommunityRatingSchema.safeParse({
      gameplay_rating: 5,
      visuals_rating: 5,
      audio_rating: 5,
      story_rating: 5,
      value_rating: 5,
      review_title: "Bagus",
      review_body: "   ",
    });
    expect(titleWithoutBody.success).toBe(false);

    const tooLongTitle = upsertCommunityRatingSchema.safeParse({
      gameplay_rating: 5,
      visuals_rating: 5,
      audio_rating: 5,
      story_rating: 5,
      value_rating: 5,
      review_title: "A".repeat(151),
      review_body: "Ulasan lengkap yang valid lebih dari sepuluh huruf.",
    });
    expect(tooLongTitle.success).toBe(false);

    const nonStringTitle = upsertCommunityRatingSchema.safeParse({
      gameplay_rating: 5,
      visuals_rating: 5,
      audio_rating: 5,
      story_rating: 5,
      value_rating: 5,
      review_title: 123,
    });
    expect(nonStringTitle.success).toBe(false);
  });

  it("rewrites asset URLs cleanly, drops invalid screenshot IDs, and strips upstream URLs & unsafe avatars in reviews", () => {
    expect(buildPublicAssetProxyUrl("777")).toBe("/api/public/assets/777");
    expect(buildPublicAssetProxyUrl("777abc")).toBeNull();

    const sanitizedDetail = sanitizePublicGameDetailPayload({
      data: {
        ...SAMPLE_DETAIL,
        cover_asset_id: "501",
        cover_url: "http://localhost:8000/api/v1/public/assets/501",
        screenshots: [
          {
            id: "502",
            original_filename: "a.png",
            sort_order: 1,
            image_url: "http://localhost:8000/api/v1/public/assets/502",
          },
          {
            id: "bad-id",
            original_filename: "evil.png",
            sort_order: 2,
            image_url: "https://evil.example/evil.png",
          },
        ],
      },
    });

    expect(sanitizedDetail?.cover_url).toBe("/api/public/assets/501");
    expect(sanitizedDetail?.screenshots).toHaveLength(1);
    expect(sanitizedDetail?.screenshots[0]?.image_url).toBe("/api/public/assets/502");

    const sanitizedReviews = sanitizePublicReviewsPayload({
      data: [
        {
          id: 1,
          gameplay_rating: 5,
          visuals_rating: 5,
          audio_rating: 5,
          story_rating: 5,
          value_rating: 5,
          overall_rating: 5,
          review_title: null,
          review_body: null,
          created_at: "2026-12-20T00:00:00Z",
          updated_at: "2026-12-20T00:00:00Z",
          reviewer: {
            id: 5,
            full_name: "Sari",
            username: "sari",
            profile_picture: "http://127.0.0.1:8080/ssrf.png",
          },
        },
      ],
      links: {
        first: "http://localhost:8000/api/v1/public/games/x/reviews?page=1",
        last: "http://localhost:8000/api/v1/public/games/x/reviews?page=1",
        prev: null,
        next: null,
      },
      meta: {
        current_page: 1,
        last_page: 1,
        per_page: 10,
        total: 1,
        path: "http://localhost:8000/api/v1/public/games/x/reviews",
        links: [{ url: "http://localhost:8000/secret" }],
      },
    });

    expect(sanitizedReviews.data[0]?.reviewer?.profile_picture).toBeNull();
    expect(sanitizedReviews.links.first).toBeNull();
    expect("path" in sanitizedReviews.meta).toBe(false);
    expect("links" in sanitizedReviews.meta).toBe(false);
  });
});

describe("Issue #39 BFF Routes Security & OpenAPI Alignment", () => {
  beforeEach(() => {
    mockCallLaravelApi.mockReset();
    mockCookieGet.mockReset();
  });

  it("rejects invalid slug with 404 PUBLIC_GAME_NOT_FOUND and sanitizes public reviews response", async () => {
    const badReq = new NextRequest("http://localhost:3000/api/public/games/BAD_SLUG!/reviews");
    const badRes = await getPublicReviewsRoute(badReq, {
      params: Promise.resolve({ slug: "BAD_SLUG!" }),
    });
    expect(badRes.status).toBe(404);
    expect(mockCallLaravelApi).not.toHaveBeenCalled();

    mockCallLaravelApi.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        data: EMPTY_REVIEWS.data,
        links: { first: "http://localhost:8000/api/v1/leak", last: null, prev: null, next: null },
        meta: { current_page: 1, last_page: 1, per_page: 10, total: 1, path: "http://localhost:8000/leak" },
      },
    });

    const req = new NextRequest(
      "http://localhost:3000/api/public/games/legenda-samudra/reviews?per_page=99&has_review=true&sort=highest",
    );
    const res = await getPublicReviewsRoute(req, {
      params: Promise.resolve({ slug: "legenda-samudra" }),
    });
    expect(res.status).toBe(200);
    expect(mockCallLaravelApi).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/public/games/legenda-samudra/reviews?page=1&per_page=20&sort=highest&has_review=1"),
      { method: "GET" },
    );
    const body = await res.json();
    expect(body.links.first).toBeNull();
    expect(body.meta.path).toBeUndefined();
  });

  it("preserves session cookie on 403 COI errors and handles DELETE without JSON body", async () => {
    mockCookieGet.mockReturnValue({ value: "valid-token" });

    // COI 403 on PUT must NOT expire auth cookie
    mockCallLaravelApi.mockResolvedValueOnce({
      ok: false,
      status: 403,
      data: { message: "COI", code: "COI_SELF_RATING_FORBIDDEN" },
    });

    const putReq = new NextRequest("http://localhost:3000/api/games/legenda-samudra/community-rating", {
      method: "PUT",
      headers: {
        host: "localhost:3000",
        origin: "http://localhost:3000",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        gameplay_rating: 5,
        visuals_rating: 5,
        audio_rating: 5,
        story_rating: 5,
        value_rating: 5,
      }),
    });
    const putRes = await putRatingRoute(putReq, {
      params: Promise.resolve({ slug: "legenda-samudra" }),
    });
    expect(putRes.status).toBe(403);
    expect(putRes.cookies.get("igrs_auth_token")).toBeUndefined();

    // DELETE works WITHOUT Content-Type: application/json
    mockCallLaravelApi.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        message: "Deleted",
        data: { summary: SAMPLE_DETAIL.community_rating_summary },
      },
    });
    const delReq = new NextRequest("http://localhost:3000/api/games/legenda-samudra/community-rating", {
      method: "DELETE",
      headers: {
        host: "localhost:3000",
        origin: "http://localhost:3000",
      },
    });
    const delRes = await deleteRatingRoute(delReq, {
      params: Promise.resolve({ slug: "legenda-samudra" }),
    });
    expect(delRes.status).toBe(200);

    // 401 on GET /me MUST clear auth cookie
    mockCallLaravelApi.mockResolvedValueOnce({
      ok: false,
      status: 401,
      data: { message: "Unauthenticated.", code: "UNAUTHENTICATED" },
    });
    const meReq = new NextRequest("http://localhost:3000/api/games/legenda-samudra/community-rating/me", {
      method: "GET",
    });
    const meRes = await getMeRatingRoute(meReq, {
      params: Promise.resolve({ slug: "legenda-samudra" }),
    });
    expect(meRes.status).toBe(401);
    expect(meRes.cookies.get("igrs_auth_token")?.value).toBe("");
  });
});

describe("Issue #39 GameDetailView, CommunityRatingForm & PublicGameCard UI", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("links PublicGameCard cleanly to /games/[slug]", () => {
    render(
      <PublicGameCard
        game={{
          id: 10,
          title: "Legenda Samudra",
          slug: "legenda-samudra",
          description: "Desc",
          publisher_name: null,
          game_mode: "single_player",
          primary_language: "Indonesian",
          release_status: "released",
          release_date: "2026-12-01",
          studio: { id: 3, studio_name: "Samudra Studio", country: "ID" },
          official_age_category: SAMPLE_DETAIL.official_age_category,
          published_version: { id: 21, version_number: "1.0.0", published_at: null },
          genres: [],
          platforms: [],
          cover_asset_id: 501,
          cover_url: "/api/public/assets/501",
        }}
      />,
    );

    const link = screen.getByRole("link", { name: /Legenda Samudra/i });
    expect(link).toHaveAttribute("href", "/games/legenda-samudra");
  });

  it("renders guest CTA with ?redirect= and COI block state while strictly separating Official IGRS vs Community", () => {
    const { rerender } = render(
      <GameDetailView
        game={SAMPLE_DETAIL}
        initialReviews={EMPTY_REVIEWS}
        initialRatingState={{ status: "guest" }}
      />,
    );

    expect(screen.getByRole("heading", { name: /Klasifikasi Usia Resmi IGRS/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Rating & Ulasan Pemain/i })).toBeInTheDocument();
    expect(screen.getByText(/Penilaian Komunitas \(Non-Resmi\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Simulasi Sistem Pendukung Klasifikasi Usia IGRS/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Masuk untuk Memberi Rating/i })).toHaveAttribute(
      "href",
      "/login?redirect=%2Fgames%2Flegenda-samudra",
    );

    rerender(
      <GameDetailView
        game={SAMPLE_DETAIL}
        initialReviews={EMPTY_REVIEWS}
        initialRatingState={{
          status: "resolved",
          canRate: false,
          conflictCode: "COI_SELF_RATING_FORBIDDEN",
          conflictReason: "Developer pemilik studio tidak dapat menilai game sendiri.",
          rating: null,
        }}
      />,
    );
    expect(screen.getByText(/Developer pemilik studio tidak dapat menilai game sendiri/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Kirim Rating/i })).toBeNull();
  });

  it("allows eligible Player to submit 5-aspect rating + review and delete inline cleanly", async () => {
    const updatedSummary = {
      ...SAMPLE_DETAIL.community_rating_summary,
      total_ratings: 2,
      overall_average: 4.7,
    };

    const fetchMock = vi
      .fn()
      // PUT /community-rating
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "Saved",
            data: {
              rating: {
                id: 2,
                gameplay_rating: 5,
                visuals_rating: 5,
                audio_rating: 5,
                story_rating: 5,
                value_rating: 5,
                overall_rating: 5,
                review_title: "Wajib Coba",
                review_body: "Kualitas mekanik permainan dan musiknya luar biasa.",
                created_at: "2026-12-20T01:00:00Z",
                updated_at: "2026-12-20T01:00:00Z",
                reviewer: null,
              },
              summary: updatedSummary,
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      // Re-fetch reviews after PUT
      .mockResolvedValueOnce(
        new Response(JSON.stringify(EMPTY_REVIEWS), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
      // DELETE /community-rating
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "Deleted",
            data: { summary: SAMPLE_DETAIL.community_rating_summary },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      // Re-fetch reviews after DELETE
      .mockResolvedValueOnce(
        new Response(JSON.stringify(EMPTY_REVIEWS), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <GameDetailView
        game={SAMPLE_DETAIL}
        initialReviews={EMPTY_REVIEWS}
        initialRatingState={{
          status: "resolved",
          canRate: true,
          conflictCode: null,
          conflictReason: null,
          rating: null,
        }}
      />,
    );

    // Pick 5 for all 5 aspects
    for (const aspect of ["Gameplay", "Visual", "Audio", "Cerita", "Nilai"]) {
      fireEvent.click(screen.getByRole("radio", { name: new RegExp(`^${aspect} skor 5 dari 5$`, "i") }));
    }
    fireEvent.change(screen.getByLabelText(/Judul Ulasan/i), { target: { value: "Wajib Coba" } });
    fireEvent.change(screen.getByRole("textbox", { name: /Ulasan Tertulis/i }), {
      target: { value: "Kualitas mekanik permainan dan musiknya luar biasa." },
    });

    fireEvent.click(screen.getByRole("button", { name: /Kirim Rating/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
    expect(
      screen.getByText(/Rating dan ulasan Anda berhasil disimpan/i),
    ).toBeInTheDocument();
    expect(screen.getByText("4.7")).toBeInTheDocument();

    // Trigger inline delete confirmation & confirm
    fireEvent.click(screen.getByRole("button", { name: /Hapus Rating/i }));
    fireEvent.click(screen.getByRole("button", { name: /Ya, Hapus Rating/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(4);
    });
    expect(
      screen.getByText(/Rating Anda telah dihapus/i),
    ).toBeInTheDocument();
  });
});
