import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refreshMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: refreshMock,
  }),
}));

import { EvaluatorWorkbenchShell } from "@/components/evaluator/EvaluatorWorkbenchShell";
import type { EvaluatorWorkbenchBundle } from "@/lib/validators/evaluator";

const baseCategories = [
  { id: 1, code: "SU", name: "Semua Umur", min_age: 0, description: "Untuk semua umur", sort_order: 1 },
  { id: 4, code: "13+", name: "13 Tahun Ke Atas", min_age: 13, description: "Kekerasan fantasi ringan", sort_order: 4 },
];

const baseIndicators = [
  {
    id: 10,
    code: "violence",
    name: "Kekerasan",
    description: "Elemen pertarungan dalam game.",
    sort_order: 1,
    is_active: true,
    default_min_age_category: { id: 4, code: "13+", name: "13+", min_age: 13 },
  },
];

function makeBundle(
  overrides: Partial<EvaluatorWorkbenchBundle> = {},
): EvaluatorWorkbenchBundle {
  return {
    submission: {
      id: 25,
      game_version_id: 9,
      parent_submission_id: null,
      submitted_by: 1,
      attempt_number: 1,
      status: "waiting_for_review",
      submitted_at: "2026-12-14T08:00:00Z",
      created_at: "2026-12-14T00:00:00Z",
      updated_at: "2026-12-14T08:00:00Z",
      game_version: {
        id: 9,
        game_id: 4,
        version_number: "1.0.0",
        update_type: "initial_release",
        changelog: "Initial release",
        is_published_version: false,
        published_at: null,
        game: {
          id: 4,
          developer_profile_id: 2,
          title: "Pendekar Nusantara",
          slug: "pendekar-nusantara",
          description: "Petualangan aksi Nusantara.",
          publisher_name: "Garuda Pub",
          game_mode: "single_player",
          primary_language: "Indonesian",
          release_status: "unreleased",
          release_date: null,
          official_age_category: null,
          developer_profile: {
            id: 2,
            studio_name: "Garuda Studio",
            country: "Indonesia",
            verification_status: "verified",
            deleted_at: null,
          },
          genres: [{ id: 1, slug: "rpg", name: "RPG" }],
          platforms: [{ id: 1, slug: "pc", name: "PC" }],
        },
      },
      assets: [
        {
          id: 102,
          submission_id: 25,
          asset_type: "screenshot",
          visibility: "private",
          original_filename: "combat-scene.png",
          mime_type: "image/png",
          file_size_bytes: 4096,
          sort_order: 0,
          stream_url: "/api/assets/102",
        },
        {
          id: 103,
          submission_id: 25,
          asset_type: "gameplay_video",
          visibility: "private",
          original_filename: "gameplay.mp4",
          mime_type: "video/mp4",
          file_size_bytes: 51200,
          sort_order: 1,
          stream_url: "/api/assets/103",
        },
      ],
      content_declaration: {
        id: 30,
        submission_id: 25,
        declared_by: 1,
        additional_notes: "Pertarungan fantasi.",
        confirmed_accurate: true,
        declared_at: "2026-12-14T07:50:00Z",
        details: [
          {
            id: 1,
            indicator_id: 10,
            is_present: true,
            severity: "moderate",
            developer_notes: "Pedang fantasi.",
            indicator: baseIndicators[0],
          },
        ],
      },
      ai_result: {
        id: 7,
        submission_id: 25,
        status: "completed",
        recommended_category_id: 4,
        recommended_age_code: "13+",
        overall_confidence: 0.87,
        ai_provider: "heuristic",
        ai_model_version: "igrs-heuristic-v1",
        uncertainty_notes: "Video gameplay tidak dianalisis AI pada MVP.",
        requires_human_review: true,
        findings: [
          {
            indicator_code: "violence",
            detected: true,
            severity: "moderate",
            confidence_score: 0.86,
            evidence_asset_ids: [102],
            notes: "Adegan pertarungan pedang.",
          },
        ],
        analyzed_at: "2026-12-14T08:01:00Z",
        updated_at: "2026-12-14T08:01:00Z",
      },
      evaluation: null,
    },
    evaluation: null,
    decision_history: [],
    categories: baseCategories,
    indicators: baseIndicators,
    ...overrides,
  };
}

describe("EvaluatorWorkbenchShell (Issue #19)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    refreshMock.mockReset();
  });

  it("renders Regulatory Separation warning on AI tab, uses /api/assets/[id] for video/screenshots, and jumps cross-tab on evidence click", () => {
    render(<EvaluatorWorkbenchShell initialBundle={makeBundle()} currentUserId={99} />);

    // Claim required before editing
    expect(
      screen.getByRole("button", { name: /Mulai Evaluasi/i }),
    ).toBeInTheDocument();

    // Switch to AI Pre-Rating tab
    fireEvent.click(screen.getByRole("tab", { name: /Hasil AI Pre-Rating/i }));
    expect(
      screen.getByText(/Preliminary — Rekomendasi AI Internal/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/87%/)).toBeInTheDocument();

    // Jump to screenshot #102 from AI findings
    fireEvent.click(screen.getByRole("button", { name: /Lihat Bukti #102/i }));
    const img = screen.getByAltText("combat-scene.png");
    expect(img).toHaveAttribute("src", "/api/assets/102");
    const videoEl = document.querySelector("video");
    expect(videoEl).toHaveAttribute("src", "/api/assets/103");
  });

  it("handles pipeline processing state cleanly and locks when claimed by another evaluator", () => {
    const processingBundle = makeBundle();
    processingBundle.submission.status = "ai_analysis";
    render(<EvaluatorWorkbenchShell initialBundle={processingBundle} currentUserId={99} />);
    expect(screen.getByRole("button", { name: /Segarkan Status/i })).toBeInTheDocument();

    const claimedOther = makeBundle();
    claimedOther.submission.status = "under_evaluation";
    claimedOther.evaluation = {
      id: 1,
      submission_id: 25,
      evaluator_id: 500,
      evaluator: { id: 500, full_name: "Nadia Evaluator", username: "nadia" },
      recommended_category_id: null,
      recommended_category: null,
      assessment_summary: null,
      started_at: "2026-12-14T08:05:00Z",
      completed_at: null,
      details: [],
      updated_at: "2026-12-14T08:05:00Z",
    };
    render(<EvaluatorWorkbenchShell initialBundle={claimedOther} currentUserId={99} />);
    expect(screen.getByText(/Nadia Evaluator/i)).toBeInTheDocument();
  });

  it("enforces incomplete-assessment guard before approved, saves assessment, and confirms official rating", async () => {
    const activeBundle = makeBundle();
    activeBundle.submission.status = "under_evaluation";
    activeBundle.evaluation = {
      id: 1,
      submission_id: 25,
      evaluator_id: 99,
      evaluator: { id: 99, full_name: "Self Evaluator", username: "self_eval" },
      recommended_category_id: null,
      recommended_category: null,
      assessment_summary: null,
      started_at: "2026-12-14T08:05:00Z",
      completed_at: null,
      details: [],
      updated_at: "2026-12-14T08:05:00Z",
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              ...activeBundle.evaluation,
              recommended_category_id: 4,
              updated_at: "2026-12-14T08:10:00Z",
              details: [
                {
                  id: 11,
                  indicator_id: 10,
                  is_present: true,
                  severity: "moderate",
                  evaluator_notes: "Terverifikasi pada video.",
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
            data: {
              submission: {
                ...activeBundle.submission,
                status: "approved",
              },
              evaluation: {
                ...activeBundle.evaluation,
                completed_at: "2026-12-14T08:15:00Z",
              },
              decision: {
                id: 99,
                submission_id: 25,
                evaluation_id: 1,
                version_number: "1.0.0",
                attempt_number: 1,
                decided_by: 99,
                decider: { id: 99, full_name: "Self Evaluator", username: "self_eval" },
                decision: "approved",
                age_category: baseCategories[1],
                decision_reason: "Seluruh bukti visual konsisten untuk 13+.",
                ai_agreed: true,
                decided_at: "2026-12-14T08:15:00Z",
              },
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    render(<EvaluatorWorkbenchShell initialBundle={activeBundle} currentUserId={99} />);

    // Attempt approve before saving indicators -> blocked cleanly
    fireEvent.change(screen.getByLabelText(/Kategori Usia Resmi Keputusan/i), {
      target: { value: "4" },
    });
    fireEvent.change(screen.getByLabelText(/Alasan Keputusan Resmi/i), {
      target: { value: "Seluruh bukti visual konsisten untuk 13+." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Terbitkan Keputusan/i }));
    expect(
      screen.getByText(/Simpan penilaian seluruh indikator/i),
    ).toBeInTheDocument();

    // Save assessment first (preserving typed decision_reason!)
    fireEvent.click(screen.getByRole("button", { name: /Simpan Draf Penilaian/i }));
    await waitFor(() => {
      expect(screen.getByText(/Draf penilaian manual berhasil disimpan/i)).toBeInTheDocument();
    });

    // Now Terbitkan Keputusan opens modal and keeps decision_reason intact
    fireEvent.click(screen.getByRole("button", { name: /Terbitkan Keputusan/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Ya, Tetapkan Keputusan/i }),
    );
    await waitFor(() => {
      expect(screen.getByText(/Keputusan resmi berhasil ditetapkan/i)).toBeInTheDocument();
    });
  });
});
