import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const pushMock = vi.fn();
const refreshMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    refresh: refreshMock,
  }),
}));

import { GameVersionManagerPanel } from "@/components/developer/submission/GameVersionManagerPanel";
import type { DeveloperGameDetail } from "@/lib/validators/submission";

function makeGameDetail(overrides: Partial<DeveloperGameDetail> = {}): DeveloperGameDetail {
  return {
    id: 10,
    developer_profile_id: 2,
    title: "Nusantara Odyssey",
    slug: "nusantara-odyssey",
    description: "RPG Nusantara klasik.",
    publisher_name: "Garuda Pub",
    game_mode: "single_player",
    primary_language: "Indonesian",
    release_status: "unreleased",
    release_date: null,
    official_age_category: {
      id: 4,
      code: "13+",
      name: "13 Tahun Ke Atas",
      min_age: 13,
      description: "Kekerasan ringan.",
      sort_order: 4,
    },
    genres: [{ id: 1, slug: "rpg", name: "RPG" }],
    platforms: [{ id: 1, slug: "pc", name: "PC" }],
    versions: [
      {
        id: 20,
        game_id: 10,
        version_number: "1.0.0",
        update_type: "initial_release",
        changelog: "Rilis awal.",
        is_published_version: true,
        published_at: "2026-12-10T00:00:00Z",
        created_at: "2026-12-09T00:00:00Z",
        submissions: [
          {
            id: 100,
            game_version_id: 20,
            parent_submission_id: null,
            attempt_number: 1,
            status: "approved",
            assets_count: 3,
            submitted_at: "2026-12-09T01:00:00Z",
            created_at: "2026-12-09T00:00:00Z",
            updated_at: "2026-12-10T00:00:00Z",
            rating_decisions: [
              {
                id: 1,
                decision: "approved",
                decision_reason: "Memenuhi kriteria usia 13+ secara penuh.",
                ai_agreed: true,
                decided_at: "2026-12-10T00:00:00Z",
                age_category: {
                  id: 4,
                  code: "13+",
                  name: "13+",
                  min_age: 13,
                  description: "Kekerasan ringan.",
                  sort_order: 4,
                },
                decider: { id: 60, full_name: "Nadia Evaluator", username: "nadia" },
              },
            ],
          },
        ],
      },
    ],
    created_at: "2026-12-09T00:00:00Z",
    updated_at: "2026-12-10T00:00:00Z",
    ...overrides,
  };
}

describe("GameVersionManagerPanel (Issue #23)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    pushMock.mockReset();
    refreshMock.mockReset();
  });

  it("toggles release status omitting blank release_date and creates a new Minor Patch version", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: { id: 10, release_status: "released", release_date: "2026-12-14" },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: { id: 205, status: "draft" },
          }),
          { status: 201, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <GameVersionManagerPanel
        initialGame={makeGameDetail()}
        isVerifiedDeveloper={true}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Publikasikan ke Katalog/i }));
    await waitFor(() => {
      expect(screen.getByText(/Tayang Publik/i)).toBeInTheDocument();
    });
    const releaseReqBody = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(releaseReqBody).toEqual({ release_status: "released" });

    fireEvent.change(screen.getByLabelText(/Nomor Versi Baru/i), {
      target: { value: "1.0.1" },
    });
    fireEvent.change(screen.getByLabelText(/Catatan Perubahan Versi/i), {
      target: { value: "Perbaikan bug audio pada adegan pembuka game." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Buat Draft Versi Baru/i }));

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/developer/submissions/205/edit");
    });
  });

  it("gates revision button strictly by parent_submission_id and creates revision draft on revision_required", async () => {
    const revGame = makeGameDetail({
      official_age_category: null,
      versions: [
        {
          id: 21,
          game_id: 10,
          version_number: "1.0.0",
          update_type: "initial_release",
          changelog: "Awal",
          is_published_version: false,
          published_at: null,
          created_at: "2026-12-10T00:00:00Z",
          submissions: [
            {
              id: 101,
              game_version_id: 21,
              parent_submission_id: null,
              attempt_number: 1,
              status: "revision_required",
              assets_count: 2,
              submitted_at: "2026-12-10T01:00:00Z",
              created_at: "2026-12-10T00:00:00Z",
              updated_at: "2026-12-11T00:00:00Z",
              rating_decisions: [
                {
                  id: 2,
                  decision: "revision_required",
                  decision_reason: "Unggah video gameplay resolusi lebih jelas.",
                  ai_agreed: null,
                  decided_at: "2026-12-11T00:00:00Z",
                  age_category: null,
                  decider: { id: 60, full_name: "Nadia Evaluator", username: "nadia" },
                },
              ],
            },
          ],
        },
      ],
    });

    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({ data: { id: 102, status: "draft", attempt_number: 2 } }),
        { status: 201, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<GameVersionManagerPanel initialGame={revGame} isVerifiedDeveloper={true} />);
    expect(
      screen.getByText(/Unggah video gameplay resolusi lebih jelas./i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Buat Draft Perbaikan/i }));
    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/developer/submissions/102/edit");
    });
  });
});
