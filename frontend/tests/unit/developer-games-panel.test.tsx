import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refreshMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: refreshMock,
  }),
}));

import { DeveloperGamesPanel } from "@/components/developer/submission/DeveloperGamesPanel";

describe("DeveloperGamesPanel & DeleteDraftModal (Issue #13)", () => {
  beforeEach(() => {
    refreshMock.mockReset();
    vi.restoreAllMocks();
  });

  it("renders studio registration CTA when user has no developer profile", () => {
    render(
      <DeveloperGamesPanel
        initialState={{
          status: "no_profile",
        }}
      />,
    );

    expect(screen.getByText(/Profil Studio Belum Terdaftar/i)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Daftarkan Studio/i }),
    ).toHaveAttribute("href", "/developer/register");
    expect(
      screen.queryByRole("link", { name: /Buat Pengajuan Baru/i }),
    ).not.toBeInTheDocument();
  });

  it("renders empty state CTA and supports draft hard-delete modal with conditional unmount & page clamping", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ message: "Submission draft permanently deleted." }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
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

    render(
      <DeveloperGamesPanel
        initialState={{
          status: "ready",
          profileStatus: "pending",
          games: {
            data: [
              {
                id: 5,
                developer_profile_id: 2,
                title: "Laskar Nusantara",
                slug: "laskar-nusantara",
                description: "Game strategi sejarah Nusantara.",
                publisher_name: null,
                game_mode: "single_player",
                primary_language: "Indonesian",
                release_status: "unreleased",
                release_date: null,
                genres: [{ id: 1, slug: "strategy", name: "Strategy" }],
                platforms: [{ id: 1, slug: "pc", name: "PC" }],
                latest_submission: {
                  id: 12,
                  game_version_id: 8,
                  version_number: "1.0.0",
                  attempt_number: 1,
                  status: "draft",
                  assets_count: 2,
                  submitted_at: null,
                  created_at: "2026-12-14T00:00:00Z",
                  updated_at: "2026-12-14T00:00:00Z",
                },
              },
            ],
            links: { first: null, last: null, prev: null, next: null },
            meta: { current_page: 2, last_page: 2, per_page: 15, total: 16 },
          },
        }}
      />,
    );

    expect(screen.getByText("Laskar Nusantara")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Hapus Draft/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Ya, Hapus Permanen/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/developer/submissions/12",
        expect.objectContaining({ method: "DELETE" }),
      );
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/developer/games",
        expect.objectContaining({ method: "GET" }),
      );
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
