import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AboutFaqAccordion } from "@/components/public/AboutFaqAccordion";
import { PublicCatalogBrowser } from "@/components/public/PublicCatalogBrowser";
import { RatingGuideView } from "@/components/public/RatingGuideView";
import type { PublicCatalogResponse } from "@/lib/validators/public-catalog";

const replaceMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: replaceMock,
  }),
  usePathname: () => "/games",
}));

const BASE_CATALOG: PublicCatalogResponse = {
  data: [
    {
      id: 12,
      title: "Pendekar Khatulistiwa",
      slug: "pendekar-khatulistiwa",
      description: "Aksi petualangan budaya Nusantara.",
      publisher_name: null,
      game_mode: "single_player",
      primary_language: "Indonesian",
      release_status: "released",
      release_date: null,
      studio: { id: 5, studio_name: "Garuda Studio", country: "Indonesia" },
      official_age_category: {
        id: 4,
        code: "13+",
        name: "Usia 13+",
        min_age: 13,
        description: "Remaja 13 tahun ke atas.",
        sort_order: 4,
      },
      published_version: {
        id: 30,
        version_number: "1.0.0",
        published_at: "2026-12-10T10:00:00Z",
      },
      genres: [{ id: 1, slug: "action", name: "Action" }],
      platforms: [{ id: 1, slug: "pc", name: "PC" }],
      cover_asset_id: 911,
      cover_url: "/api/public/assets/911",
    },
  ],
  links: { first: null, last: null, prev: null, next: null },
  meta: { current_page: 1, last_page: 1, per_page: 12, total: 1 },
  taxonomies: {
    age_categories: [
      { id: 1, code: "SU", name: "Semua Umur", min_age: 0, description: "Semua usia.", sort_order: 1 },
      { id: 4, code: "13+", name: "Usia 13+", min_age: 13, description: "Remaja.", sort_order: 4 },
      { id: 6, code: "18+", name: "Usia 18+", min_age: 18, description: "Dewasa.", sort_order: 6 },
    ],
    genres: [{ id: 1, slug: "action", name: "Action" }],
    platforms: [{ id: 1, slug: "pc", name: "PC" }],
  },
};

describe("Issue #35 Public Showcase & Catalog UI", () => {
  beforeEach(() => {
    replaceMock.mockReset();
    vi.restoreAllMocks();
  });

  it("renders PublicCatalogBrowser cards via /api/public/assets/[id], links to /games/[slug], encodes 18+ filter, and handles empty reset", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ...BASE_CATALOG,
            data: [],
            meta: { current_page: 1, last_page: 1, per_page: 12, total: 0 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(BASE_CATALOG), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <PublicCatalogBrowser
        initialCatalog={BASE_CATALOG}
        initialFilters={{
          search: "",
          age_category: [],
          genre: [],
          platform: [],
          game_mode: "",
          language: "",
          sort: "latest",
          page: 1,
        }}
      />,
    );

    expect(screen.getByText("Pendekar Khatulistiwa")).toBeInTheDocument();
    const img = screen.getByRole("img", { name: /Sampul Pendekar Khatulistiwa/i });
    expect(img).toHaveAttribute("src", "/api/public/assets/911");
    expect(screen.getByRole("link", { name: /Pendekar Khatulistiwa/i })).toHaveAttribute(
      "href",
      "/games/pendekar-khatulistiwa",
    );

    // Toggle 18+ checkbox and ensure URLSearchParams encodes '+' -> '%2B'
    fireEvent.click(screen.getByRole("checkbox", { name: /18\+/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    const calledUrl = String(fetchMock.mock.calls[0][0]);
    expect(calledUrl).toContain("age_category%5B%5D=18%2B");

    expect(await screen.findByText(/Tidak ada game yang cocok/i)).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: /Reset Filter/i })[0]);
    await waitFor(() => {
      expect(screen.getByText("Pendekar Khatulistiwa")).toBeInTheDocument();
    });
  });

  it("renders RatingGuideView 6 tiers, active indicators, and RULE-02 simulation disclaimer", () => {
    render(
      <RatingGuideView
        guide={{
          categories: [
            { id: 1, code: "SU", name: "Semua Umur", min_age: 0, description: "Cocok untuk segala usia.", sort_order: 1 },
            { id: 6, code: "18+", name: "Usia 18+", min_age: 18, description: "Konten dewasa.", sort_order: 6 },
          ],
          indicators: [
            {
              id: 1,
              code: "violence",
              name: "Kekerasan",
              description: "Adegan pertarungan dalam permainan.",
              sort_order: 1,
              is_active: true,
              default_min_age_category: { id: 4, code: "13+", name: "Usia 13+", min_age: 13 },
            },
          ],
          disclaimer: {
            is_simulation: true,
            title: "Simulasi Sistem Pendukung Klasifikasi Usia Game Indonesia",
            body: "Platform IGRS ini merupakan simulasi edukatif berbasis Permenkominfo No. 2 Tahun 2024.",
          },
          stats: {
            released_games_count: 5,
            verified_studios_count: 2,
            categories_count: 6,
          },
        }}
      />,
    );

    expect(screen.getByText(/Simulasi Sistem Pendukung/i)).toBeInTheDocument();
    expect(screen.getByText("Semua Umur")).toBeInTheDocument();
    expect(screen.getByText("Kekerasan")).toBeInTheDocument();
    expect(screen.getByText(/IGRS 13\+/i)).toBeInTheDocument();
  });

  it("toggles FAQ accordion items accessibly on AboutFaqAccordion", () => {
    render(<AboutFaqAccordion />);
    const firstQuestion = screen.getByRole("button", {
      name: /Apakah klasifikasi IGRS di portal ini bersifat sertifikat resmi/i,
    });
    expect(firstQuestion).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(firstQuestion);
    expect(firstQuestion).toHaveAttribute("aria-expanded", "false");
  });
});
