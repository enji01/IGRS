// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as publicAssetGet } from "@/app/api/public/assets/[id]/route";
import { GET as publicGamesGet } from "@/app/api/public/games/route";
import { GET as publicRatingGuideGet } from "@/app/api/public/rating-guide/route";

describe("Issue #35 Public Catalog BFF & Media Proxy Routes", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.LARAVEL_API_URL = "http://127.0.0.1:8000";
  });

  it("relays public games with [] array params, rewrites cover_url, strips Laravel links/meta.path, and never clears cookies", async () => {
    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: [
            {
              id: 12,
              title: "Ksatria Samudra",
              slug: "ksatria-samudra",
              description: "Game aksi.",
              publisher_name: "Nusantara Pub",
              game_mode: "single_player",
              primary_language: "Indonesian",
              release_status: "released",
              release_date: "2026-12-10",
              studio: { id: 5, studio_name: "Garuda", country: "Indonesia" },
              official_age_category: {
                id: 6,
                code: "18+",
                name: "Usia 18+",
                min_age: 18,
                description: "Dewasa.",
                sort_order: 6,
              },
              published_version: {
                id: 30,
                version_number: "1.0.0",
                published_at: "2026-12-10T10:00:00Z",
              },
              genres: [{ id: 1, slug: "action", name: "Action" }],
              platforms: [{ id: 1, slug: "pc", name: "PC" }],
              cover_asset_id: 911,
              cover_url: "http://127.0.0.1:8000/api/v1/public/assets/911",
            },
          ],
          links: {
            first: "http://127.0.0.1:8000/api/v1/public/games?page=1",
            last: "http://127.0.0.1:8000/api/v1/public/games?page=1",
            prev: null,
            next: null,
          },
          meta: {
            current_page: 1,
            last_page: 1,
            per_page: 12,
            total: 1,
            path: "http://127.0.0.1:8000/api/v1/public/games",
            links: [{ url: "http://127.0.0.1:8000/api/v1/public/games?page=1", label: "1", active: true }],
          },
          taxonomies: {
            age_categories: [],
            genres: [],
            platforms: [],
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchSpy);

    const req = new NextRequest(
      "http://127.0.0.1:3000/api/public/games?q=Ksatria&age_category=SU,18%2B&genre[]=action&sort=min_age_asc",
    );
    const res = await publicGamesGet(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    const calledUrl = new URL(String(fetchSpy.mock.calls[0][0]));
    expect(calledUrl.pathname).toBe("/api/v1/public/games");
    expect(calledUrl.searchParams.get("search")).toBe("Ksatria");
    expect(calledUrl.searchParams.getAll("age_category[]")).toEqual(["SU", "18+"]);
    expect(calledUrl.searchParams.getAll("genre[]")).toEqual(["action"]);
    expect(calledUrl.searchParams.get("sort")).toBe("min_age_asc");

    expect(json.data[0].cover_url).toBe("/api/public/assets/911");
    expect(json.links).toEqual({ first: null, last: null, prev: null, next: null });
    expect(json.meta.path).toBeUndefined();
    expect(json.meta.links).toBeUndefined();
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("relays rating-guide safely and never clears auth cookies on upstream errors", async () => {
    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: "Unauthorized", code: "UNAUTHENTICATED" }), {
        status: 401,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchSpy);

    const res = await publicRatingGuideGet(
      new NextRequest("http://127.0.0.1:3000/api/public/rating-guide"),
    );

    expect(res.status).toBe(401);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("enforces strict integer bounds, PUBLIC_IMAGE_MIME_ALLOWLIST, and uniform 404 anti-oracle on /api/public/assets/[id]", async () => {
    const invalidIds = ["0", "01", "abc", "99999999999999999999"];
    for (const badId of invalidIds) {
      const res = await publicAssetGet(
        new NextRequest(`http://127.0.0.1:3000/api/public/assets/${badId}`),
        { params: Promise.resolve({ id: badId }) },
      );
      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body).toEqual({
        message: "Public asset not found.",
        code: "PUBLIC_ASSET_NOT_FOUND",
      });
    }

    // Reject upstream PDF & SVG with stream cancel and identical 404
    const pdfCancel = vi.fn(async () => {});
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce({
        status: 200,
        headers: new Headers({ "content-type": "application/pdf" }),
        body: { cancel: pdfCancel },
      })
      .mockResolvedValueOnce({
        status: 200,
        headers: new Headers({ "content-type": "image/svg+xml" }),
        body: { cancel: vi.fn(async () => {}) },
      })
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "Missing", code: "ASSET_FILE_MISSING" }), {
          status: 404,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(new Uint8Array([137, 80, 78, 71]), {
          status: 200,
          headers: { "content-type": "image/png", "content-length": "4" },
        }),
      );
    vi.stubGlobal("fetch", fetchSpy);

    const pdfRes = await publicAssetGet(
      new NextRequest("http://127.0.0.1:3000/api/public/assets/911"),
      { params: Promise.resolve({ id: "911" }) },
    );
    expect(pdfRes.status).toBe(404);
    expect(await pdfRes.json()).toEqual({
      message: "Public asset not found.",
      code: "PUBLIC_ASSET_NOT_FOUND",
    });
    expect(pdfCancel).toHaveBeenCalledTimes(1);

    const svgRes = await publicAssetGet(
      new NextRequest("http://127.0.0.1:3000/api/public/assets/912"),
      { params: Promise.resolve({ id: "912" }) },
    );
    expect(svgRes.status).toBe(404);
    expect(await svgRes.json()).toEqual({
      message: "Public asset not found.",
      code: "PUBLIC_ASSET_NOT_FOUND",
    });

    const missingFileRes = await publicAssetGet(
      new NextRequest("http://127.0.0.1:3000/api/public/assets/913"),
      { params: Promise.resolve({ id: "913" }) },
    );
    expect(missingFileRes.status).toBe(404);
    expect(await missingFileRes.json()).toEqual({
      message: "Public asset not found.",
      code: "PUBLIC_ASSET_NOT_FOUND",
    });

    const pngRes = await publicAssetGet(
      new NextRequest("http://127.0.0.1:3000/api/public/assets/914"),
      { params: Promise.resolve({ id: "914" }) },
    );
    expect(pngRes.status).toBe(200);
    expect(pngRes.headers.get("content-type")).toBe("image/png");
    expect(pngRes.headers.get("x-content-type-options")).toBe("nosniff");
    expect(pngRes.headers.get("content-security-policy")).toBe("default-src 'none'");
    expect(pngRes.headers.get("content-disposition")).toBe("inline");
    expect(pngRes.headers.get("set-cookie")).toBeNull();
  });
});
