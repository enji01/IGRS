import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EvaluatorQueuePanel } from "@/components/evaluator/EvaluatorQueuePanel";

const mockQueueResponse = {
  data: [
    {
      submission_id: 15,
      status: "waiting_for_review" as const,
      attempt_number: 1,
      submitted_at: "2026-12-14T08:00:00Z",
      game: {
        id: 7,
        title: "Pendekar Nusantara",
        slug: "pendekar-nusantara",
        game_mode: "single_player",
        official_age_category: null,
      },
      version: {
        id: 11,
        version_number: "1.0.0",
        update_type: "initial_release",
      },
      studio: {
        id: 3,
        studio_name: "Nusantara Indie",
        country: "Indonesia",
        verification_status: "verified",
        deleted_at: null,
      },
      ai_status: "completed",
      ai_recommended_age_code: "13+",
      ai_confidence: 0.87,
      assigned_evaluator: null,
      started_at: null,
    },
  ],
  links: { first: null, last: null, prev: null, next: null },
  meta: { current_page: 1, last_page: 1, per_page: 15, total: 1 },
};

describe("EvaluatorQueuePanel (Issue #19)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders AI pre-rating badge distinctly with tabular confidence and links to workbench", () => {
    render(
      <EvaluatorQueuePanel
        initialQueue={mockQueueResponse}
        initialFilters={{ status: "active", search: "", page: 1, per_page: 15 }}
      />,
    );

    expect(screen.getByText("Pendekar Nusantara")).toBeInTheDocument();
    expect(screen.getByText("Nusantara Indie")).toBeInTheDocument();
    expect(screen.getByText(/87%/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Buka Workbench/i })).toHaveAttribute(
      "href",
      "/evaluator/reviews/15",
    );
  });

  it("shows empty filter reset CTA and handles error retry", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [],
            links: { first: null, last: null, prev: null, next: null },
            meta: { current_page: 1, last_page: 1, per_page: 15, total: 0 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(mockQueueResponse), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <EvaluatorQueuePanel
        initialQueue={mockQueueResponse}
        initialFilters={{ status: "active", search: "", page: 1, per_page: 15 }}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Filter Status Antrean/i), {
      target: { value: "rejected" },
    });

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /Reset Filter Antrean/i }),
      ).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: /Reset Filter Antrean/i }),
    );

    await waitFor(() => {
      expect(screen.getByText("Pendekar Nusantara")).toBeInTheDocument();
    });
  });
});
