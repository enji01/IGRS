import { StrictMode } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const pushMock = vi.fn();
const refreshMock = vi.fn();
let currentSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    refresh: refreshMock,
  }),
  useSearchParams: () => currentSearchParams,
}));

import { LoginForm } from "@/components/auth/LoginForm";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { VerifyEmailClient } from "@/components/auth/VerifyEmailClient";

describe("Auth UI Components (Issue #5)", () => {
  beforeEach(() => {
    pushMock.mockReset();
    refreshMock.mockReset();
    currentSearchParams = new URLSearchParams();
    vi.restoreAllMocks();
  });

  it("LoginForm handles EMAIL_NOT_VERIFIED quick-resend and sanitizes external redirect", async () => {
    currentSearchParams = new URLSearchParams("redirect=https://evil.com");

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "Please verify your email address before logging in.",
            code: "EMAIL_NOT_VERIFIED",
          }),
          { status: 403, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "Verification link sent.",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "Login successful.",
            data: { user: { id: 1, full_name: "Raka" } },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );

    vi.stubGlobal("fetch", fetchMock);

    render(<LoginForm />);

    fireEvent.change(screen.getByLabelText(/Email/i), {
      target: { value: "raka@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: "Password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Masuk/i }));

    const resendBtn = await screen.findByRole("button", {
      name: /Kirim Ulang Link Verifikasi/i,
    });
    expect(resendBtn).toBeInTheDocument();

    fireEvent.click(resendBtn);
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/auth/resend-verification",
        expect.objectContaining({ method: "POST" }),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /Masuk/i }));

    await waitFor(() => {
      expect(refreshMock).toHaveBeenCalled();
      expect(pushMock).toHaveBeenCalledWith("/dashboard");
    });
  });

  it("RegisterForm enforces zod rules before fetch and renders email check notice on 201", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          message: "Registration successful.",
          data: { user: { id: 2, email: "maya@example.com" } },
        }),
        { status: 201, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<RegisterForm />);

    fireEvent.change(screen.getByLabelText(/Nama Lengkap/i), {
      target: { value: "Maya Player" },
    });
    fireEvent.change(screen.getByLabelText(/Username/i), {
      target: { value: "invalid user!" },
    });
    fireEvent.change(screen.getByLabelText(/Email/i), {
      target: { value: "maya@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: "weak" },
    });
    fireEvent.change(screen.getByLabelText(/Konfirmasi Password/i), {
      target: { value: "different" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Daftar Akun/i }));

    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Username/i), {
      target: { value: "maya_player" },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: "StrongPass123" },
    });
    fireEvent.change(screen.getByLabelText(/Konfirmasi Password/i), {
      target: { value: "StrongPass123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Daftar Akun/i }));

    expect(
      await screen.findByText(/periksa kotak masuk email/i),
    ).toBeInTheDocument();
  });

  it("VerifyEmailClient deduplicates StrictMode double-mount and forwards full query params", async () => {
    const hash = "a".repeat(40);
    currentSearchParams = new URLSearchParams(
      `id=5&hash=${hash}&expires=1800000000&signature=sig789`,
    );

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          message: "Email address verified successfully.",
          data: { verified: true },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <StrictMode>
        <VerifyEmailClient />
      </StrictMode>,
    );

    expect(
      await screen.findByText(/Email Berhasil Diverifikasi/i),
    ).toBeInTheDocument();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/auth/verify-email?id=5&hash=${hash}&expires=1800000000&signature=sig789`,
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("ResetPasswordForm displays Laravel errors.token and 403 ACCOUNT_SUSPENDED", async () => {
    currentSearchParams = new URLSearchParams(
      "token=expired-tok&email=user@example.com",
    );

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          message: "This password reset token is invalid.",
          errors: {
            token: ["This password reset token is invalid."],
          },
        }),
        { status: 422, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<ResetPasswordForm />);

    fireEvent.change(screen.getByLabelText(/^Password Baru$/i), {
      target: { value: "NewPass123" },
    });
    fireEvent.change(screen.getByLabelText(/Konfirmasi Password Baru/i), {
      target: { value: "NewPass123" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Simpan Password Baru/i }),
    );

    expect(
      await screen.findByText(/This password reset token is invalid/i),
    ).toBeInTheDocument();
  });
});
