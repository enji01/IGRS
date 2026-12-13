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

import { ProfileDetailsForm } from "@/components/profile/ProfileDetailsForm";
import { UpdatePasswordForm } from "@/components/profile/UpdatePasswordForm";

describe("Profile UI Components (Issue #5)", () => {
  const sampleUser = {
    id: 10,
    full_name: "Sari Admin",
    username: "sari_admin",
    email: "sari@example.com",
    profile_picture: "https://cdn.example.com/avatars/sari.png",
    account_status: "active" as const,
    email_verified_at: "2026-12-13T10:00:00+00:00",
    roles: [
      { id: 1, slug: "player", name: "Player" },
      { id: 4, slug: "admin", name: "Administrator" },
    ],
    developer_profile: null,
    created_at: "2026-12-13T10:00:00+00:00",
  };

  beforeEach(() => {
    pushMock.mockReset();
    refreshMock.mockReset();
    vi.restoreAllMocks();
  });

  it("keeps username and email read-only, renders role badges and guarded avatar with error fallback, and sends explicit null on clear", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          message: "Profile updated successfully.",
          data: {
            ...sampleUser,
            full_name: "Sari Updated",
            profile_picture: null,
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<ProfileDetailsForm initialUser={sampleUser} />);

    expect(screen.getByDisplayValue("sari_admin")).toHaveAttribute("readonly");
    expect(screen.getByDisplayValue("sari@example.com")).toHaveAttribute(
      "readonly",
    );
    expect(screen.getByText("Administrator")).toBeInTheDocument();

    const img = screen.getByRole("img", { name: /Sari Admin/i });
    expect(img).toHaveAttribute("referrerpolicy", "no-referrer");

    // Simulate broken external image -> renders initials fallback "SA"
    fireEvent.error(img);
    expect(screen.getByText("SA")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Nama Lengkap/i), {
      target: { value: "Sari Updated" },
    });
    fireEvent.change(screen.getByLabelText(/URL Foto Profil/i), {
      target: { value: "   " },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Simpan Perubahan Profil/i }),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/profile",
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({
            full_name: "Sari Updated",
            profile_picture: null,
          }),
        }),
      );
      expect(refreshMock).toHaveBeenCalled();
    });
  });

  it("UpdatePasswordForm surfaces current_password error on 422 and clears inputs on 200", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "The password is incorrect.",
            errors: { current_password: ["The current password is incorrect."] },
          }),
          { status: 422, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ message: "Password updated successfully." }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    render(<UpdatePasswordForm />);

    const currentInput = screen.getByLabelText(/Password Saat Ini/i);
    const nextInput = screen.getByLabelText(/^Password Baru$/i);
    const confirmInput = screen.getByLabelText(/Konfirmasi Password Baru/i);

    fireEvent.change(currentInput, { target: { value: "WrongPass123" } });
    fireEvent.change(nextInput, { target: { value: "NewPass456" } });
    fireEvent.change(confirmInput, { target: { value: "NewPass456" } });
    fireEvent.click(screen.getByRole("button", { name: /Ubah Password/i }));

    expect(
      await screen.findByText(/The current password is incorrect/i),
    ).toBeInTheDocument();

    fireEvent.change(currentInput, { target: { value: "CurrentPass123" } });
    fireEvent.click(screen.getByRole("button", { name: /Ubah Password/i }));

    expect(
      await screen.findByText(/Password updated successfully/i),
    ).toBeInTheDocument();

    expect((currentInput as HTMLInputElement).value).toBe("");
    expect((nextInput as HTMLInputElement).value).toBe("");
  });
});
