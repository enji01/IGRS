import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refreshMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: refreshMock,
  }),
}));

import { DeveloperRegistrationPanel } from "@/components/developer/DeveloperRegistrationPanel";

const baseProfile = {
  id: 11,
  user_id: 1,
  studio_name: "Nusantara Studio",
  country: "Indonesia",
  website_url: "https://nusantara.example.com",
  contact_email: "studio@nusantara.id",
  contact_phone: "+62-811-1111",
  supporting_document_note: "NIB 1234567890",
  verification_status: "pending" as const,
  verified_at: null,
  rejection_reason: null,
  created_at: "2026-12-13T10:00:00+00:00",
  updated_at: "2026-12-13T10:00:00+00:00",
};

describe("DeveloperRegistrationPanel (Issue #9)", () => {
  beforeEach(() => {
    refreshMock.mockReset();
    vi.restoreAllMocks();
  });

  it("submits initial registration on not_found, transitions to locked Pending state, and calls router.refresh()", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          message: "Developer profile registered.",
          data: { ...baseProfile, verification_status: "pending" },
        }),
        { status: 201, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <DeveloperRegistrationPanel
        initialState={{ status: "not_found" }}
        defaultContactEmail="player@example.com"
      />,
    );

    fireEvent.change(screen.getByLabelText(/Nama Studio/i), {
      target: { value: "Nusantara Studio" },
    });
    fireEvent.change(screen.getByLabelText(/Negara/i), {
      target: { value: "Indonesia" },
    });
    fireEvent.change(screen.getByLabelText(/Email Kontak/i), {
      target: { value: "studio@nusantara.id" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Ajukan Profil Studio/i }),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/developer/profile",
        expect.objectContaining({ method: "POST" }),
      );
      expect(refreshMock).toHaveBeenCalled();
    });

    expect(
      screen.getByText("Menunggu Verifikasi", { exact: true }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Nama Studio/i)).toBeDisabled();
  });

  it("renders archived (409 DEVELOPER_PROFILE_ARCHIVED) and error (5xx) states without exposing editable inputs", () => {
    const { unmount } = render(
      <DeveloperRegistrationPanel
        initialState={{
          status: "archived",
          message: "This developer profile has been archived.",
        }}
        defaultContactEmail="player@example.com"
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(/archived|arsip/i);
    expect(screen.queryByLabelText(/Nama Studio/i)).not.toBeInTheDocument();
    unmount();

    render(
      <DeveloperRegistrationPanel
        initialState={{
          status: "error",
          message: "Gagal memuat profil studio.",
        }}
        defaultContactEmail="player@example.com"
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(/Gagal memuat/i);
  });

  it("shows rejection_reason on Rejected and allows full resubmit via PATCH", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          message: "Developer profile updated.",
          data: {
            ...baseProfile,
            studio_name: "Nusantara Interactive",
            verification_status: "pending",
            rejection_reason: null,
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <DeveloperRegistrationPanel
        initialState={{
          status: "ready",
          profile: {
            ...baseProfile,
            verification_status: "rejected",
            rejection_reason: "Lampirkan URL portofolio studio yang aktif.",
          },
        }}
        defaultContactEmail="player@example.com"
      />,
    );

    expect(
      screen.getByText(/Lampirkan URL portofolio studio yang aktif\./i),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Nama Studio/i), {
      target: { value: "Nusantara Interactive" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Ajukan Ulang Verifikasi/i }),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/developer/profile",
        expect.objectContaining({ method: "PATCH" }),
      );
      expect(refreshMock).toHaveBeenCalled();
    });

    expect(screen.getByLabelText(/Nama Studio/i)).toBeDisabled();
  });

  it("keeps studio_name and country readOnly when Verified, sends only 4 contact fields on PATCH, updates local state, and sanitizes website_url", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          message: "Developer profile updated.",
          data: {
            ...baseProfile,
            verification_status: "verified",
            verified_at: "2026-12-14T01:00:00+00:00",
            website_url: "https://updated.example.com/",
            contact_email: "ops@nusantara.id",
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <DeveloperRegistrationPanel
        initialState={{
          status: "ready",
          profile: {
            ...baseProfile,
            verification_status: "verified",
            verified_at: "2026-12-14T01:00:00+00:00",
            website_url: "javascript:alert(1)",
          },
        }}
        defaultContactEmail="player@example.com"
      />,
    );

    const studioInput = screen.getByLabelText(/Nama Studio/i);
    const countryInput = screen.getByLabelText(/Negara/i);
    expect(studioInput).toHaveAttribute("readonly");
    expect(studioInput).not.toBeDisabled();
    expect(countryInput).toHaveAttribute("readonly");
    expect(countryInput).not.toBeDisabled();

    // Unsafe javascript: URL must not become an active anchor
    expect(screen.queryByRole("link", { name: /javascript:/i })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Website Studio/i), {
      target: { value: "https://updated.example.com" },
    });
    fireEvent.change(screen.getByLabelText(/Email Kontak/i), {
      target: { value: "OPS@NUSANTARA.ID" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Simpan Kontak Studio/i }),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const sentPayload = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(sentPayload).not.toHaveProperty("studio_name");
    expect(sentPayload).not.toHaveProperty("country");
    expect(sentPayload.contact_email).toBe("ops@nusantara.id");
    expect(refreshMock).toHaveBeenCalled();

    const safeLink = await screen.findByRole("link", {
      name: /updated\.example\.com/i,
    });
    expect(safeLink).toHaveAttribute("target", "_blank");
    expect(safeLink).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("handles 409 DEVELOPER_PROFILE_ALREADY_EXISTS + deterministic key remount, 422 aria-invalid, 429 Retry-After, and 401 session-expired link", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "A developer profile already exists for this account.",
            code: "DEVELOPER_PROFILE_ALREADY_EXISTS",
          }),
          { status: 409, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "Too Many Attempts.",
          }),
          {
            status: 429,
            headers: {
              "content-type": "application/json",
              "retry-after": "25",
            },
          },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "Unauthenticated.",
            code: "UNAUTHENTICATED",
          }),
          { status: 401, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const { rerender } = render(
      <DeveloperRegistrationPanel
        key="not_found"
        initialState={{ status: "not_found" }}
        defaultContactEmail="player@example.com"
      />,
    );

    // 422 client validation sets aria-invalid & text-sm
    fireEvent.click(
      screen.getByRole("button", { name: /Ajukan Profil Studio/i }),
    );
    const studioInput = screen.getByLabelText(/Nama Studio/i);
    expect(studioInput).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText(/Nama studio minimal 2 karakter/i)).toHaveClass(
      "text-sm",
    );

    // Fill valid values -> trigger 409 ALREADY_EXISTS + router.refresh()
    fireEvent.change(studioInput, { target: { value: "Nusantara Studio" } });
    fireEvent.change(screen.getByLabelText(/Negara/i), {
      target: { value: "Indonesia" },
    });
    fireEvent.change(screen.getByLabelText(/Email Kontak/i), {
      target: { value: "studio@nusantara.id" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Ajukan Profil Studio/i }),
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/already exists/i);
      expect(refreshMock).toHaveBeenCalled();
    });

    // Trigger 429 Retry-After
    fireEvent.click(
      screen.getByRole("button", { name: /Ajukan Profil Studio/i }),
    );
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/25 detik/i);
    });

    // Trigger 401 session expired link
    fireEvent.click(
      screen.getByRole("button", { name: /Ajukan Profil Studio/i }),
    );
    await waitFor(() => {
      expect(screen.getByRole("link", { name: /Masuk Ulang/i })).toHaveAttribute(
        "href",
        "/login?redirect=/developer/register",
      );
    });

    // Simulate Server Gate re-rendering with a new deterministic key after router.refresh()
    rerender(
      <DeveloperRegistrationPanel
        key={`ready-${baseProfile.id}-pending-${baseProfile.updated_at}`}
        initialState={{ status: "ready", profile: baseProfile }}
        defaultContactEmail="player@example.com"
      />,
    );
    expect(
      screen.getByText("Menunggu Verifikasi", { exact: true }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Nama Studio/i)).toBeDisabled();
  });
});
