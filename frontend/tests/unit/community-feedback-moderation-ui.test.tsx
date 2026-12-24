import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminReportsPanel } from "@/components/admin/AdminReportsPanel";
import { GameFeedbackHub } from "@/components/community/GameFeedbackHub";
import { PlayerActivityPanel } from "@/components/community/PlayerActivityPanel";
import { EvaluatorContentFeedbackPanel } from "@/components/evaluator/EvaluatorContentFeedbackPanel";
import type {
  AdminReportsResponse,
  EvaluatorContentFeedbacksResponse,
  FeedbackContextData,
  PlayerActivityData,
} from "@/lib/validators/community-feedback";

const SAMPLE_CONTEXT: FeedbackContextData = {
  game: { id: 10, title: "Legenda Samudra", slug: "legenda-samudra" },
  can_submit_feedback: true,
  feedback_conflict_code: null,
  feedback_conflict_reason: null,
  can_submit_report: true,
  report_conflict_code: null,
  report_conflict_reason: null,
  indicators: [
    {
      id: 2,
      code: "FANTASY_VIOLENCE",
      name: "Kekerasan Fantasi",
      description: "Pertarungan bergaya fantasi.",
    },
  ],
  recent_reviews: [
    {
      id: 55,
      gameplay_rating: 5,
      visuals_rating: 4,
      audio_rating: 4,
      story_rating: 4,
      value_rating: 5,
      overall_rating: 4.4,
      review_title: "Keren sekali",
      review_body: "Alur pertempuran sangat seru untuk remaja.",
      created_at: "2026-12-20T10:00:00Z",
      updated_at: "2026-12-20T10:00:00Z",
      reviewer: {
        id: 7,
        full_name: "Pemain Publik",
        username: "pemain1",
        profile_picture: null,
      },
    },
  ],
};

const SAMPLE_ACTIVITY: PlayerActivityData = {
  tab: "overview",
  summary: { ratings_count: 1, feedbacks_count: 1, reports_count: 1 },
  ratings: [
    {
      id: 201,
      gameplay_rating: 5,
      visuals_rating: 4,
      audio_rating: 4,
      story_rating: 5,
      value_rating: 5,
      overall_rating: 4.6,
      review_title: "Mantap",
      review_body: "Gameplay solid.",
      created_at: "2026-12-19T10:00:00Z",
      updated_at: "2026-12-19T10:00:00Z",
      game: { id: 10, title: "Legenda Samudra", slug: "legenda-samudra", release_status: "released" },
    },
  ],
  feedbacks: [
    {
      id: 301,
      feedback_type: "understated_severity",
      suggested_severity: "strong",
      description: "Babak akhir cukup menegangkan.",
      evidence_note: "Level 4",
      status: "reviewed",
      resolution_notes: "Sedang diperiksa ulang oleh tim evaluator.",
      reviewed_at: "2026-12-20T09:00:00Z",
      created_at: "2026-12-19T12:00:00Z",
      updated_at: "2026-12-20T09:00:00Z",
      game: { id: 10, title: "Legenda Samudra", slug: "legenda-samudra", release_status: "released" },
      game_version: { id: 21, version_number: "1.0.0" },
      indicator: { id: 2, code: "FANTASY_VIOLENCE", name: "Kekerasan Fantasi", description: "" },
      reporter: null,
      reviewer: { id: 3, full_name: "Evaluator Satu", username: "eval1" },
    },
  ],
  reports: [
    {
      id: 401,
      target_type: "community_rating",
      target_id: 99,
      reason_category: "spam",
      description: "Ulasan mengandung spam tautan eksternal.",
      status: "resolved",
      action_taken: "review_removed",
      resolution_notes: "Ulasan spam dihapus moderator.",
      resolved_at: "2026-12-20T11:00:00Z",
      created_at: "2026-12-20T08:00:00Z",
      updated_at: "2026-12-20T11:00:00Z",
      game: { id: 10, title: "Legenda Samudra", slug: "legenda-samudra", release_status: "released" },
      reporter: null,
      resolver: { id: 1, full_name: "Admin IGRS", username: "admin" },
      reported_rating: null,
    },
  ],
  meta: null,
};

const SAMPLE_EVALUATOR_FEEDBACKS: EvaluatorContentFeedbacksResponse = {
  data: [
    {
      id: 501,
      feedback_type: "missing_indicator",
      suggested_severity: "moderate",
      description: "Ada efek mengejutkan pada misi gua gelap.",
      evidence_note: "Menit 08:30",
      status: "pending",
      resolution_notes: null,
      reviewed_at: null,
      created_at: "2026-12-20T08:00:00Z",
      updated_at: "2026-12-20T08:00:00Z",
      game: { id: 10, title: "Legenda Samudra", slug: "legenda-samudra", release_status: "released" },
      game_version: { id: 21, version_number: "1.0.0" },
      indicator: { id: 2, code: "FANTASY_VIOLENCE", name: "Kekerasan Fantasi", description: "" },
      reporter: { id: 7, full_name: "Pemain Publik", username: "pemain1" },
      reviewer: null,
    },
    {
      id: 502,
      feedback_type: "other",
      suggested_severity: null,
      description: "Sudah masuk status ditinjau.",
      evidence_note: null,
      status: "reviewed",
      resolution_notes: "Dicek evaluator.",
      reviewed_at: "2026-12-20T09:00:00Z",
      created_at: "2026-12-20T07:00:00Z",
      updated_at: "2026-12-20T09:00:00Z",
      game: { id: 10, title: "Legenda Samudra", slug: "legenda-samudra", release_status: "released" },
      game_version: { id: 21, version_number: "1.0.0" },
      indicator: null,
      reporter: { id: 7, full_name: "Pemain Publik", username: "pemain1" },
      reviewer: { id: 3, full_name: "Evaluator Satu", username: "eval1" },
    },
  ],
  meta: { current_page: 1, last_page: 1, per_page: 15, total: 2 },
};

const SAMPLE_ADMIN_REPORTS: AdminReportsResponse = {
  data: [
    {
      id: 601,
      target_type: "community_rating",
      target_id: 55,
      reason_category: "spam",
      description: "Mengandung promosi produk judi.",
      status: "open",
      action_taken: null,
      resolution_notes: null,
      resolved_at: null,
      created_at: "2026-12-20T10:00:00Z",
      updated_at: "2026-12-20T10:00:00Z",
      game: { id: 10, title: "Legenda Samudra", slug: "legenda-samudra", release_status: "released" },
      reporter: { id: 7, full_name: "Pemain Publik", username: "pemain1" },
      resolver: null,
      reported_rating: {
        id: 55,
        gameplay_rating: 1,
        visuals_rating: 1,
        audio_rating: 1,
        story_rating: 1,
        value_rating: 1,
        overall_rating: 1,
        review_title: "Promo Situs",
        review_body: "Klik tautan ini sekarang.",
        created_at: "2026-12-20T09:00:00Z",
        updated_at: "2026-12-20T09:00:00Z",
        reviewer: {
          id: 9,
          full_name: "Akun Pelanggar",
          username: "pelanggar",
          profile_picture: null,
        },
      },
    },
  ],
  counts: { open: 1, in_review: 0, resolved: 0, dismissed: 0 },
  meta: { current_page: 1, last_page: 1, per_page: 15, total: 1 },
};

describe("Issue #43 Community Feedback, Player Activity & Moderation UI", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders GameFeedbackHub with deep-link review fallback and submits content feedback", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          message: "Masukan konten berhasil dikirim.",
          data: SAMPLE_ACTIVITY.feedbacks[0],
        }),
        { status: 201, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <GameFeedbackHub
        game={SAMPLE_CONTEXT.game}
        initialContext={SAMPLE_CONTEXT}
        initialTab="report"
        initialTargetType="community_rating"
        initialRatingId={999}
      />,
    );

    expect(
      screen.getByText(/Target tautan langsung: Ulasan Terpilih #999/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Masukan Konten IGRS/i }));
    fireEvent.change(screen.getByLabelText(/Deskripsi Masukan Konten/i), {
      target: { value: "Pertarungan bos memiliki adegan intens yang perlu penyesuaian." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Kirim Masukan Konten/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/games/legenda-samudra/content-feedback",
        expect.objectContaining({ method: "POST" }),
      );
    });
    expect(await screen.findByText(/Masukan konten berhasil dikirim/i)).toBeInTheDocument();
  });

  it("renders PlayerActivityPanel with redacted moderated review notice and graceful error", () => {
    render(<PlayerActivityPanel initialActivity={SAMPLE_ACTIVITY} />);
    expect(screen.getByText(/Aktivitas Komunitas & Rating Saya/i)).toBeInTheDocument();
    expect(screen.getByText(/Ulasan disembunyikan oleh moderator/i)).toBeInTheDocument();

    render(
      <PlayerActivityPanel
        initialActivity={null}
        initialError="Layanan aktivitas sedang sibuk."
      />,
    );
    expect(screen.getByText(/Layanan aktivitas sedang sibuk/i)).toBeInTheDocument();
  });

  it("enforces valid transitions and disables reviewed->reviewed in EvaluatorContentFeedbackPanel", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          message: "Masukan konten ditandai selesai ditindaklanjuti.",
          data: {
            ...SAMPLE_EVALUATOR_FEEDBACKS.data[0],
            status: "actioned",
            resolution_notes: "Indikator ditambahkan pada evaluasi revisi.",
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<EvaluatorContentFeedbackPanel initialFeedbacks={SAMPLE_EVALUATOR_FEEDBACKS} />);

    // Select item #502 (already 'reviewed') -> "Tandai Ditinjau" must be disabled
    fireEvent.click(screen.getByRole("button", { name: /Sudah masuk status ditinjau/i }));
    expect(screen.getByRole("button", { name: /Tandai Sedang Ditinjau/i })).toBeDisabled();

    // Select item #501 (pending) -> transition to actioned
    fireEvent.click(screen.getByRole("button", { name: /Ada efek mengejutkan pada misi gua gelap/i }));
    fireEvent.change(screen.getByLabelText(/Catatan Resolusi Evaluator/i), {
      target: { value: "Indikator ditambahkan pada evaluasi revisi." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Tindak Lanjuti/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/evaluator/content-feedbacks/501",
        expect.objectContaining({ method: "PATCH" }),
      );
    });
  });

  it("handles AdminReportsPanel soft-delete review toggle and COI error message cleanly", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "Anda tidak dapat memoderasi laporan yang menargetkan Anda sendiri.",
            code: "COI_SELF_MODERATION_FORBIDDEN",
          }),
          { status: 403, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "Laporan komunitas berhasil diselesaikan.",
            data: {
              ...SAMPLE_ADMIN_REPORTS.data[0],
              status: "resolved",
              action_taken: "review_removed",
              resolution_notes: "Ulasan spam telah dihapus.",
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    render(<AdminReportsPanel initialReports={SAMPLE_ADMIN_REPORTS} currentAdminId={1} />);

    fireEvent.change(screen.getByLabelText(/Catatan Resolusi Moderator/i), {
      target: { value: "Ulasan spam terbukti melanggar aturan." },
    });
    fireEvent.click(screen.getByLabelText(/Hapus ulasan terlapor \(Soft Delete\)/i));
    fireEvent.click(screen.getByRole("button", { name: /Selesaikan Laporan/i }));

    expect(
      await screen.findByText(
        /tidak dapat memoderasi laporan yang berkaitan dengan akun atau konten milik Anda/i,
      ),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Selesaikan Laporan/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
  });
});
