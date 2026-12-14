import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refreshMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: refreshMock,
  }),
}));

import { AdminDeveloperQueuePanel } from "@/components/admin/AdminDeveloperQueuePanel";

const sampleQueueResponse = {
  data: [
    {
      id: 21,
      user_id: 99,
      studio_name: "Admin Self Studio",
      country: "Indonesia",
      website_url: "https://self.example.com",
      contact_email: "self@admin.id",
      contact_phone: null,
      supporting_document_note: null,
      verification_status: "pending" as const,
      verified_at: null,
      rejection_reason: null,
      created_at: "2026-12-14T00:00:00+00:00",
      updated_at: "2026-12-14T00:00:00+00:00",
      verified_by: null,
      user: {
        id: 99,
        full_name: "Sari Admin",
        username: "sari_admin",
        email: "admin@example.com",
        account_status: "active" as const,
      },
      verifier: null,
    },
    {
      id: 22,
      user_id: 5,
      studio_name: "Karya Indie Studio",
      country: "Indonesia",
      website_url: "javascript:alert(1)",
      contact_email: "indie@example.com",
      contact_phone: "+62-812-3456",
      supporting_document_note: "Akta studio terdaftar.",
      verification_status: "pending" as const,
      verified_at: null,
      rejection_reason: null,
      created_at: "2026-12-14T00:05:00+00:00",
      updated_at: "2026-12-14T00:05:00+00:00",
      verified_by: null,
      user: null,
      verifier: null,
    },
  ],
  meta: {
    current_page: 1,
    from: 1,
    last_page: 1,
    per_page: 15,
    to: 2,
    total: 2,
  },
};

describe("AdminDeveloperQueuePanel & RejectDeveloperModal (Issue #9)", () => {
  beforeEach(() => {
    refreshMock.mockReset();
    vi.restoreAllMocks();
  });

  it("renders preventive self-disable, user email & account_status, verified_at, safe nullable user fallback, and suppresses unsafe javascript: URLs", () => {
    render(
      <AdminDeveloperQueuePanel
        initialQueue={{
          ...sampleQueueResponse,
          data: [
            sampleQueueResponse.data[0],
            {
              ...sampleQueueResponse.data[1],
              verified_at: "2026-12-14T01:30:00+00:00",
              user: {
                id: 5,
                full_name: "Suspended User",
                username: "suspended_dev",
                email: "suspended@example.com",
                account_status: "suspended",
              },
            },
          ],
        }}
        currentAdminId={99}
      />,
    );

    expect(screen.getByText(/Butuh verifikasi Admin lain/i)).toBeInTheDocument();
    expect(screen.getByText("admin@example.com")).toBeInTheDocument();
    expect(screen.getByText("suspended")).toBeInTheDocument();
    expect(screen.getByText(/Terverifikasi: 2026-12-14/i)).toBeInTheDocument();

    const approveButtons = screen.getAllByRole("button", { name: /^Setujui$/i });
    const rejectButtons = screen.getAllByRole("button", { name: /^Tolak$/i });
    expect(approveButtons[0]).toBeDisabled();
    expect(rejectButtons[0]).toBeDisabled();
    expect(approveButtons[1]).not.toBeDisabled();
    expect(rejectButtons[1]).not.toBeDisabled();

    const safeAnchor = screen.getByRole("link", { name: /self\.example\.com/i });
    expect(safeAnchor).toHaveAttribute("target", "_blank");
    expect(safeAnchor).toHaveAttribute("rel", "noopener noreferrer");

    expect(
      screen.queryByRole("link", { name: /javascript:alert/i }),
    ).not.toBeInTheDocument();
  });

  it("keeps active filter state isolated from initialQueue re-renders and disables controls while approving", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                ...sampleQueueResponse.data[1],
                verification_status: "verified",
                verified_at: "2026-12-14T01:00:00+00:00",
              },
            ],
            meta: { current_page: 1, from: 1, last_page: 1, per_page: 15, to: 1, total: 1 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify(sampleQueueResponse),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "Developer verification decision recorded successfully.",
            data: {
              ...sampleQueueResponse.data[1],
              verification_status: "verified",
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [sampleQueueResponse.data[0]],
            meta: { current_page: 1, from: 1, last_page: 1, per_page: 15, to: 1, total: 1 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const { rerender } = render(
      <AdminDeveloperQueuePanel
        initialQueue={sampleQueueResponse}
        currentAdminId={99}
      />,
    );

    fireEvent.click(screen.getByRole("tab", { name: /Terverifikasi/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("verification_status=verified"),
        expect.any(Object),
      );
    });

    // Simulate router.refresh() re-passing initialQueue (Pending tab) — must NOT overwrite Verified tab!
    rerender(
      <AdminDeveloperQueuePanel
        initialQueue={sampleQueueResponse}
        currentAdminId={99}
      />,
    );
    expect(screen.getByRole("tab", { name: /Terverifikasi/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    // Switch back to Pending tab and approve non-self row
    fireEvent.click(screen.getByRole("tab", { name: /Menunggu/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("verification_status=pending"),
        expect.any(Object),
      );
    });

    const approveButtons = await screen.findAllByRole("button", {
      name: /^Setujui$/i,
    });
    fireEvent.click(approveButtons[1]);
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/admin/developers/22/verification",
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({ verification_status: "verified" }),
        }),
      );
      expect(refreshMock).toHaveBeenCalled();
    });
  });

  it("mounts RejectDeveloperModal conditionally, validates trimmed length >= 10, supports Escape restore focus, and rejects cleanly", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "Developer verification decision recorded successfully.",
            data: {
              ...sampleQueueResponse.data[1],
              verification_status: "rejected",
              rejection_reason: "Alamat email studio tidak valid.",
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [sampleQueueResponse.data[0]],
            meta: { current_page: 1, from: 1, last_page: 1, per_page: 15, to: 1, total: 1 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AdminDeveloperQueuePanel
        initialQueue={sampleQueueResponse}
        currentAdminId={99}
      />,
    );

    // Conditional unmount: dialog does not exist in DOM initially
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    const triggerRejectBtn = screen.getAllByRole("button", { name: /^Tolak$/i })[1];
    triggerRejectBtn.focus();
    fireEvent.click(triggerRejectBtn);

    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();

    // Escape closes modal cleanly and restores focus
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.activeElement).toBe(triggerRejectBtn);

    // Re-open modal and test whitespace-only validation
    fireEvent.click(triggerRejectBtn);
    const reasonInput = screen.getByLabelText(/Alasan Penolakan/i);
    fireEvent.change(reasonInput, { target: { value: "          " } });
    fireEvent.click(
      screen.getByRole("button", { name: /Konfirmasi Penolakan/i }),
    );
    expect(screen.getByText(/minimal 10 karakter/i)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    // Valid rejection reason
    fireEvent.change(reasonInput, {
      target: { value: "Alamat email studio tidak valid." },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Konfirmasi Penolakan/i }),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/admin/developers/22/verification",
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({
            verification_status: "rejected",
            rejection_reason: "Alamat email studio tidak valid.",
          }),
        }),
      );
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(refreshMock).toHaveBeenCalled();
    });

    // Focus moves to feedback alert container after row removal instead of falling back to body
    await waitFor(() => {
      expect(document.activeElement?.textContent).toMatch(/telah ditolak/i);
    });
  });

  it("keeps decided row removed with retry banner on post-mutation refetch failure, decrements page 2 when empty on Pending, and shows 409 error inline inside RejectDeveloperModal", async () => {
    const pageTwoItem = {
      ...sampleQueueResponse.data[1],
      id: 30,
      studio_name: "Page Two Studio",
    };

    const fetchMock = vi
      .fn()
      // 1. Modal 409 inline error
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "Only pending developer profiles can be verified or rejected.",
            code: "INVALID_VERIFICATION_TRANSITION",
          }),
          { status: 409, headers: { "content-type": "application/json" } },
        ),
      )
      // 2. Approve PATCH 200 succeeds
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "Approved.",
            data: { ...pageTwoItem, verification_status: "verified" },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      // 3. Post-mutation GET refetch fails 502 (auto-decremented to page=1)
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ message: "Upstream error." }),
          { status: 502, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AdminDeveloperQueuePanel
        initialQueue={{
          data: [pageTwoItem],
          meta: {
            current_page: 2,
            from: 16,
            last_page: 2,
            per_page: 15,
            to: 16,
            total: 16,
          },
        }}
        currentAdminId={99}
      />,
    );

    // Open modal and confirm inline 409 keeps modal open
    fireEvent.click(screen.getByRole("button", { name: /^Tolak$/i }));
    fireEvent.change(screen.getByLabelText(/Alasan Penolakan/i), {
      target: { value: "Alasan penolakan valid lebih dari sepuluh." },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Konfirmasi Penolakan/i }),
    );
    await waitFor(() => {
      expect(screen.getByRole("dialog")).toHaveTextContent(
        /Only pending developer profiles/i,
      );
    });
    fireEvent.click(screen.getByRole("button", { name: /Batal/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // Approve last item on page 2 -> PATCH 200 + refetch decremented to page=1 fails -> retry banner shown & row stays removed
    fireEvent.click(screen.getByRole("button", { name: /^Setujui$/i }));
    await waitFor(() => {
      expect(
        screen.queryByRole("heading", { name: "Page Two Studio" }),
      ).not.toBeInTheDocument();
      expect(fetchMock).toHaveBeenLastCalledWith(
        "/api/admin/developers?verification_status=pending&page=1",
        expect.any(Object),
      );
      expect(
        screen.getByRole("button", { name: /Coba Muat Ulang Antrean/i }),
      ).toBeInTheDocument();
    });
  });
});
