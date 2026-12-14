import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DeveloperHubPanel } from "@/components/developer/DeveloperHubPanel";
import { SubmissionTrackerShell } from "@/components/developer/submission/SubmissionTrackerShell";
import type { SubmissionTrackerData } from "@/lib/validators/notification";

const pushMock = vi.fn();
const refreshMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    refresh: refreshMock,
  }),
}));

function makeTrackerFixture(
  overrides?: Partial<SubmissionTrackerData>,
): SubmissionTrackerData {
  return {
    submission: {
      id: 42,
      game_version_id: 8,
      parent_submission_id: null,
      submitted_by: 5,
      attempt_number: 1,
      status: "ai_unavailable",
      submitted_at: "2026-12-14T08:00:00Z",
      created_at: "2026-12-14T07:00:00Z",
      updated_at: "2026-12-14T08:05:00Z",
      game_version: {
        id: 8,
        game_id: 3,
        version_number: "1.0.0",
        update_type: "initial_release",
        changelog: "Rilis perdana",
        is_published_version: false,
        published_at: null,
        game: {
          id: 3,
          developer_profile_id: 2,
          title: "Garuda Tactics",
          slug: "garuda-tactics",
          description: "Strategi taktis nusantara.",
          publisher_name: "Garuda Studio",
          game_mode: "single_player",
          primary_language: "Indonesian",
          release_status: "unreleased",
          release_date: null,
          official_age_category: {
            id: 4,
            code: "13+",
            name: "Usia 13+",
            min_age: 13,
            description: "Remaja 13+",
            sort_order: 4,
          },
          genres: [],
          platforms: [],
        },
      },
      assets: [
        {
          id: 77,
          submission_id: 42,
          asset_type: "cover",
          visibility: "private",
          original_filename: "cover.png",
          mime_type: "image/png",
          file_size_bytes: 2048,
          sort_order: 0,
          stream_url: "/api/assets/77",
        },
      ],
      content_declaration: null,
    },
    ai_result: {
      id: 11,
      submission_id: 42,
      status: "completed",
      recommended_category_id: 4,
      recommended_age_code: "13+",
      overall_confidence: 0.87,
      ai_provider: "heuristic",
      ai_model_version: "igrs-heuristic-v1",
      uncertainty_notes: "Perlu cek adegan pertarungan.",
      requires_human_review: true,
      findings: [
        {
          indicator_code: "VIOLENCE",
          detected: true,
          severity: "mild",
          confidence_score: 0.84,
          evidence_asset_ids: [77],
          notes: "Pertarungan ringan terdeteksi.",
        },
      ],
      analyzed_at: "2026-12-14T08:02:00Z",
      updated_at: "2026-12-14T08:02:00Z",
    },
    latest_ai_job: {
      id: 9,
      attempt_number: 1,
      status: "failed_fallback",
      provider: "gemini",
      model_version: "gemini-2.0-flash",
      latency_ms: 420,
      error_code: null,
      error_message: null,
      started_at: "2026-12-14T08:01:00Z",
      finished_at: "2026-12-14T08:02:00Z",
    },
    decision_history: [
      {
        id: 6,
        submission_id: 41,
        evaluation_id: 3,
        version_number: "1.0.0",
        attempt_number: 1,
        decided_by: 9,
        decider: { id: 9, full_name: "Nadia Evaluator", username: "nadia" },
        decision: "revision_required",
        age_category: null,
        decision_reason: "Tambahkan video gameplay berdurasi minimal 30 detik.",
        ai_agreed: null,
        decided_at: "2026-12-14T08:10:00Z",
      },
    ],
    audit_timeline: [
      {
        id: 100,
        action: "developer.submission_submitted",
        label: "Pengajuan dikirim untuk verifikasi IGRS",
        actor_type: "human",
        created_at: "2026-12-14T08:00:00Z",
      },
    ],
    ...overrides,
  };
}

describe("Issue #27 DeveloperHubPanel & SubmissionTrackerShell", () => {
  beforeEach(() => {
    pushMock.mockReset();
    refreshMock.mockReset();
    vi.restoreAllMocks();
  });

  it("prioritizes profile_archived over null studio_profile without registration CTA, and shows error retry state", () => {
    const { rerender } = render(
      <DeveloperHubPanel
        initialState={{
          status: "ready",
          dashboard: {
            studio_profile: null,
            profile_archived: true,
            counts: {
              total_games: 0,
              draft_count: 0,
              in_review_count: 0,
              revision_required_count: 0,
              approved_count: 0,
              rejected_count: 0,
              released_count: 0,
            },
            recent_submissions: [],
            unread_notifications_count: 2,
          },
        }}
      />,
    );

    expect(screen.getByText(/Profil Studio Diarsipkan/i)).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /Daftarkan Studio/i }),
    ).not.toBeInTheDocument();

    rerender(
      <DeveloperHubPanel
        initialState={{
          status: "error",
          message: "Layanan studio sedang tidak tersedia.",
        }}
      />,
    );

    expect(screen.getByText(/Layanan studio sedang tidak tersedia/i)).toBeInTheDocument();
  });

  it("renders 7 KPI counts and separates Draft (/edit) vs non-Draft (/developer/submissions/[id]) links", () => {
    render(
      <DeveloperHubPanel
        initialState={{
          status: "ready",
          dashboard: {
            studio_profile: {
              id: 2,
              user_id: 5,
              studio_name: "Garuda Studio",
              country: "Indonesia",
              website_url: "https://garuda.example.com",
              contact_email: "dev@garuda.example.com",
              contact_phone: "+62811112222",
              supporting_document_note: "SIUP terlampir",
              verification_status: "verified",
              verified_at: "2026-12-13T10:00:00Z",
              rejection_reason: null,
              created_at: "2026-12-12T10:00:00Z",
              updated_at: "2026-12-13T10:00:00Z",
            },
            profile_archived: false,
            counts: {
              total_games: 4,
              draft_count: 1,
              in_review_count: 1,
              revision_required_count: 1,
              approved_count: 1,
              rejected_count: 0,
              released_count: 1,
            },
            recent_submissions: [
              {
                id: 10,
                developer_profile_id: 2,
                title: "Draft Game",
                slug: "draft-game",
                description: "Draft description",
                publisher_name: "Garuda",
                game_mode: "single_player",
                primary_language: "Indonesian",
                release_status: "unreleased",
                release_date: null,
                official_age_category: null,
                latest_submission: {
                  id: 101,
                  game_version_id: 10,
                  version_number: "1.0.0",
                  attempt_number: 1,
                  status: "draft",
                  assets_count: 1,
                  submitted_at: null,
                  created_at: "2026-12-14T08:00:00Z",
                  updated_at: "2026-12-14T08:00:00Z",
                },
              },
              {
                id: 11,
                developer_profile_id: 2,
                title: "Review Game",
                slug: "review-game",
                description: "Submitted description",
                publisher_name: "Garuda",
                game_mode: "single_player",
                primary_language: "Indonesian",
                release_status: "released",
                release_date: "2026-12-14",
                official_age_category: {
                  id: 4,
                  code: "13+",
                  name: "Usia 13+",
                  min_age: 13,
                  description: "Remaja",
                  sort_order: 4,
                },
                latest_submission: {
                  id: 102,
                  game_version_id: 11,
                  version_number: "1.0.0",
                  attempt_number: 1,
                  status: "waiting_for_review",
                  assets_count: 3,
                  submitted_at: "2026-12-14T09:00:00Z",
                  created_at: "2026-12-14T08:00:00Z",
                  updated_at: "2026-12-14T09:00:00Z",
                },
              },
            ],
            unread_notifications_count: 3,
          },
        }}
      />,
    );

    expect(screen.getByText("Total Game")).toBeInTheDocument();
    expect(screen.getByText("Ditolak")).toBeInTheDocument();
    expect(screen.getByText("Tayang Publik")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Lanjutkan Draft/i })).toHaveAttribute(
      "href",
      "/developer/submissions/101/edit",
    );
    expect(screen.getByRole("link", { name: /Lacak Pengajuan/i })).toHaveAttribute(
      "href",
      "/developer/submissions/102",
    );
  });

  it("enforces RULE-01 AI separation, RULE-04 no ai-retry button, private asset proxy URLs, and revision creation", async () => {
    const { rerender } = render(
      <SubmissionTrackerShell
        initialTracker={makeTrackerFixture()}
        isVerifiedDeveloper={true}
      />,
    );

    expect(
      screen.getByText(/Bukan Keputusan Klasifikasi Resmi IGRS/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/diteruskan otomatis ke antrean evaluasi manual/i)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /analisis ulang ai/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/Riwayat Keputusan Resmi/i)).toBeInTheDocument();
    expect(
      screen.getByText("Pengajuan dikirim untuk verifikasi IGRS"),
    ).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "cover.png" })).toHaveAttribute(
      "src",
      "/api/assets/77",
    );

    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          message: "Created",
          data: { id: 55 },
        }),
        { status: 201, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const revFixture = makeTrackerFixture();
    revFixture.submission.status = "revision_required";
    rerender(
      <SubmissionTrackerShell
        initialTracker={revFixture}
        isVerifiedDeveloper={true}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Buat Revisi Baru/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/developer/submissions/42/revisions",
        { method: "POST" },
      );
      expect(pushMock).toHaveBeenCalledWith("/developer/submissions/55/edit");
    });
  });
});
