import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refreshMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: refreshMock,
  }),
}));

import { SubmissionWizardShell } from "@/components/developer/submission/SubmissionWizardShell";

const baseTaxonomies = {
  genres: [{ id: 1, slug: "rpg", name: "RPG" }],
  platforms: [{ id: 1, slug: "pc", name: "PC" }],
  classification_indicators: [
    {
      id: 10,
      code: "violence",
      name: "Kekerasan",
      description: "Elemen pertarungan dalam game.",
      sort_order: 1,
      is_active: true,
      default_min_age_category: { id: 4, code: "13+", name: "13+", min_age: 13 },
    },
  ],
};

function makeSubmission(overrides: Record<string, unknown> = {}) {
  return {
    id: 25,
    game_version_id: 9,
    parent_submission_id: null,
    submitted_by: 1,
    attempt_number: 1,
    status: "draft" as const,
    submitted_at: null,
    created_at: "2026-12-14T00:00:00Z",
    updated_at: "2026-12-14T00:00:00Z",
    game_version: {
      id: 9,
      game_id: 4,
      version_number: "1.0.0",
      update_type: "initial_release",
      changelog: "Initial build",
      is_published_version: false,
      published_at: null,
      game: {
        id: 4,
        developer_profile_id: 2,
        title: "Pendekar Nusantara",
        slug: "pendekar-nusantara",
        description:
          "Petualangan aksi Nusantara dengan sistem pertarungan fantasi ringan.",
        publisher_name: "Garuda Pub",
        game_mode: "single_player" as const,
        primary_language: "Indonesian",
        release_status: "unreleased",
        release_date: null,
        genres: [{ id: 1, slug: "rpg", name: "RPG" }],
        platforms: [{ id: 1, slug: "pc", name: "PC" }],
      },
    },
    assets: [
      {
        id: 101,
        submission_id: 25,
        asset_type: "cover" as const,
        visibility: "private" as const,
        original_filename: "cover.png",
        mime_type: "image/png",
        file_size_bytes: 2048,
        sort_order: 0,
        stream_url: "/api/assets/101",
      },
      {
        id: 102,
        submission_id: 25,
        asset_type: "screenshot" as const,
        visibility: "private" as const,
        original_filename: "shot1.png",
        mime_type: "image/png",
        file_size_bytes: 4096,
        sort_order: 0,
        stream_url: "/api/assets/102",
      },
    ],
    content_declaration: {
      id: 30,
      submission_id: 25,
      declared_by: 1,
      additional_notes: "Catatan pengembang.",
      confirmed_accurate: true,
      declared_at: "2026-12-14T00:00:00Z",
      details: [
        {
          id: 40,
          indicator_id: 10,
          is_present: true,
          severity: "mild" as const,
          developer_notes: "Pertarungan fantasi.",
          indicator: baseTaxonomies.classification_indicators[0],
        },
      ],
    },
    ...overrides,
  };
}

describe("SubmissionWizardShell (Issue #13)", () => {
  beforeEach(() => {
    refreshMock.mockReset();
    vi.restoreAllMocks();
  });

  it("renders Step 2 assets strictly via /api/assets/[id] proxy without leaking internal paths", () => {
    render(
      <SubmissionWizardShell
        initialSubmission={makeSubmission()}
        taxonomies={baseTaxonomies}
        isVerifiedDeveloper={false}
        initialStep={2}
      />,
    );

    const images = screen.getAllByRole("img");
    expect(images[0]).toHaveAttribute("src", "/api/assets/101");
    expect(images[1]).toHaveAttribute("src", "/api/assets/102");
  });

  it("enforces RULE-07 on Step 3 by disabling final Submit when studio is not verified while allowing draft declaration save", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          message: "Content declaration saved.",
          data: makeSubmission().content_declaration,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <SubmissionWizardShell
        initialSubmission={makeSubmission()}
        taxonomies={baseTaxonomies}
        isVerifiedDeveloper={false}
        initialStep={3}
      />,
    );

    expect(
      screen.getByText(/Studio Anda Belum Diverifikasi/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Submit untuk Klasifikasi IGRS/i }),
    ).toBeDisabled();

    fireEvent.click(
      screen.getByRole("button", { name: /Simpan Deklarasi Draft/i }),
    );
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/developer/submissions/25/declaration",
        expect.objectContaining({ method: "PUT" }),
      );
    });
  });

  it("allows verified developer to confirm and submit complete draft, transitioning to read-only submitted state", async () => {
    const submittedPayload = makeSubmission({
      status: "submitted",
      submitted_at: "2026-12-14T01:00:00Z",
    });
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          message: "Game submission sent.",
          data: submittedPayload,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <SubmissionWizardShell
        initialSubmission={makeSubmission()}
        taxonomies={baseTaxonomies}
        isVerifiedDeveloper={true}
        initialStep={3}
      />,
    );

    const submitBtn = screen.getByRole("button", {
      name: /Submit untuk Klasifikasi IGRS/i,
    });
    expect(submitBtn).toBeEnabled();
    fireEvent.click(submitBtn);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /Ya, Kirim Pengajuan Resmi/i }),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/developer/submissions/25/submit",
        expect.objectContaining({ method: "POST" }),
      );
      expect(refreshMock).toHaveBeenCalled();
    });

    expect(
      screen.getByText(/Pengajuan Terkunci \(Read-Only\)/i),
    ).toBeInTheDocument();
  });

  it("blocks submit when declaration has unsaved changes and transitions to read-only on 409 SUBMISSION_LOCKED", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          message: "Submission is already locked.",
          code: "SUBMISSION_LOCKED",
        }),
        { status: 409, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <SubmissionWizardShell
        initialSubmission={makeSubmission()}
        taxonomies={baseTaxonomies}
        isVerifiedDeveloper={true}
        initialStep={3}
      />,
    );

    const submitBtn = screen.getByRole("button", {
      name: /Submit untuk Klasifikasi IGRS/i,
    });
    expect(submitBtn).toBeEnabled();

    // Editing declaration locally disables Submit until saved
    fireEvent.change(screen.getByLabelText(/Catatan Tambahan/i), {
      target: { value: "Perubahan belum disimpan." },
    });
    expect(submitBtn).toBeDisabled();

    // Save triggers 409 SUBMISSION_LOCKED -> forces wizard into Read-Only mode
    fireEvent.click(
      screen.getByRole("button", { name: /Simpan Deklarasi Draft/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Pengajuan Terkunci \(Read-Only\)/i),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/Submission is already locked\./i)).toBeInTheDocument();
  });
});
