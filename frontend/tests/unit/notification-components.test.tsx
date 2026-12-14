import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { NotificationFeedPanel } from "@/components/notifications/NotificationFeedPanel";
import { sanitizeNotificationActionUrl } from "@/lib/validators/notification";

const refreshMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: refreshMock,
  }),
}));

const sampleNotifications = [
  {
    id: 1,
    event_type: "ai_analysis_completed",
    title: "Pra-Analisis AI Selesai",
    body: "Hasil pra-rating internal tersedia untuk ditinjau.",
    action_url: "/developer/submissions/14",
    metadata: { submission_id: 14 },
    is_read: false,
    read_at: null,
    created_at: "2026-12-14T10:00:00Z",
  },
  {
    id: 2,
    event_type: "decision_approved",
    title: "Tautan Tidak Aman Harus Ditolak",
    body: "Notifikasi uji sanitasi URL.",
    action_url: "//evil.example/phishing",
    metadata: [],
    is_read: true,
    read_at: "2026-12-14T10:05:00Z",
    created_at: "2026-12-14T09:30:00Z",
  },
];

describe("Issue #27 Notification Security & UI Components", () => {
  beforeEach(() => {
    refreshMock.mockReset();
    vi.restoreAllMocks();
  });

  it("returns strictly null for unsafe, external, auth/api, or empty notification action URLs", () => {
    expect(sanitizeNotificationActionUrl("/developer/submissions/14")).toBe(
      "/developer/submissions/14",
    );
    expect(sanitizeNotificationActionUrl("/evaluator/reviews/9?tab=ai")).toBe(
      "/evaluator/reviews/9?tab=ai",
    );
    expect(sanitizeNotificationActionUrl(null)).toBeNull();
    expect(sanitizeNotificationActionUrl("")).toBeNull();
    expect(sanitizeNotificationActionUrl(" //evil.example/phish")).toBeNull();
    expect(sanitizeNotificationActionUrl("https://evil.example/login")).toBeNull();
    expect(sanitizeNotificationActionUrl("/\\evil.example")).toBeNull();
    expect(sanitizeNotificationActionUrl("/api/auth/logout")).toBeNull();
    expect(sanitizeNotificationActionUrl("/login")).toBeNull();
  });

  it("renders NotificationBell, loads unread count, toggles popover with Escape, and marks read / read-all", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/notifications/1/read" && init?.method === "PATCH") {
        return new Response(
          JSON.stringify({
            message: "Marked read",
            data: { ...sampleNotifications[0], is_read: true, read_at: "2026-12-14T10:10:00Z" },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (url === "/api/notifications/read-all" && init?.method === "POST") {
        return new Response(
          JSON.stringify({ message: "All read", data: { updated_count: 0, unread_count: 0 } }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          data: sampleNotifications,
          meta: { current_page: 1, last_page: 1, per_page: 10, total: 2, unread_count: 1 },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<NotificationBell />);

    await waitFor(() => {
      expect(screen.getByText("1")).toBeInTheDocument();
    });

    const trigger = screen.getByRole("button", { name: /notifikasi/i });
    fireEvent.click(trigger);

    expect(await screen.findByRole("dialog", { name: /pusat notifikasi/i })).toBeInTheDocument();
    expect(screen.getByText("Pra-Analisis AI Selesai")).toBeInTheDocument();
    // Safe link rendered; unsafe link MUST NOT render as anchor
    const safeLink = screen.getByRole("link", { name: /buka detail/i });
    expect(safeLink).toHaveAttribute("href", "/developer/submissions/14");
    expect(screen.getAllByRole("link", { name: /buka detail/i })).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: /tandai dibaca/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith("/api/notifications/1/read", {
        method: "PATCH",
      });
    });

    fireEvent.click(screen.getByRole("button", { name: /tandai semua dibaca/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith("/api/notifications/read-all", {
        method: "POST",
      });
    });

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: /pusat notifikasi/i })).not.toBeInTheDocument();
    });
  });

  it("renders NotificationFeedPanel filter tabs (All vs Unread), error retry, and pagination", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: sampleNotifications,
            meta: { current_page: 1, last_page: 2, per_page: 10, total: 12, unread_count: 1 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [],
            meta: { current_page: 1, last_page: 1, per_page: 10, total: 0, unread_count: 0 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "Server sibuk" }), {
          status: 500,
          headers: { "content-type": "application/json" },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    render(<NotificationFeedPanel />);

    expect(await screen.findByText("Pra-Analisis AI Selesai")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /belum dibaca/i }));
    expect(
      await screen.findByText(/tidak ada notifikasi yang belum dibaca/i),
    ).toBeInTheDocument();
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain("unread_only=true");

    fireEvent.click(screen.getByRole("button", { name: /^semua$/i }));
    expect(await screen.findByText(/server sibuk/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /coba lagi/i })).toBeInTheDocument();
  });
});
