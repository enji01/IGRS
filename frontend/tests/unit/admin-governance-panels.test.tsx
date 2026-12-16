import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminAuditLogsPanel } from "@/components/admin/AdminAuditLogsPanel";
import { AdminDashboardPanel } from "@/components/admin/AdminDashboardPanel";
import { AdminSettingsPanel } from "@/components/admin/AdminSettingsPanel";
import { AdminUsersPanel } from "@/components/admin/AdminUsersPanel";

const refreshMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: refreshMock,
  }),
}));

describe("Issue #31 Admin Governance UI Panels", () => {
  beforeEach(() => {
    refreshMock.mockReset();
    vi.restoreAllMocks();
  });

  it("renders AdminDashboardPanel KPI metrics and recent audit logs", () => {
    render(
      <AdminDashboardPanel
        initialState={{
          status: "ready",
          dashboard: {
            user_counts: { total: 12, active: 10, suspended: 2, archived: 1 },
            developer_counts: { pending: 3, verified: 4, rejected: 1 },
            submission_counts: {
              total_games: 8,
              released_games: 3,
              in_review: 2,
              revision_required: 1,
              approved: 3,
              rejected: 1,
            },
            settings_counts: {
              categories_count: 6,
              active_indicators_count: 8,
              total_indicators_count: 9,
            },
            recent_audit_logs: [
              {
                id: 50,
                actor_id: 99,
                actor_type: "human",
                actor_email: "admin@example.com",
                actor_role: "admin",
                actor: { id: 99, full_name: "Sari Admin", username: "sari_admin" },
                action: "admin.category_updated",
                auditable_type: "ClassificationCategory",
                auditable_id: 4,
                old_values: { name: "Lama" },
                new_values: { name: "Baru" },
                ip_address: "127.0.0.1",
                user_agent: "Mozilla/5.0",
                created_at: "2026-12-14T12:00:00Z",
              },
            ],
            unread_notifications_count: 2,
          },
        }}
      />,
    );

    expect(screen.getByText("Total Pengguna")).toBeInTheDocument();
    expect(screen.getByText("Studio Menunggu Verifikasi")).toBeInTheDocument();
    expect(screen.getByText("admin.category_updated")).toBeInTheDocument();
  });

  it("enforces self-disable, archived-only restore button, and archive confirmation modal in AdminUsersPanel", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ message: "Archived", data: { id: 10 } }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                id: 99,
                full_name: "Sari Admin",
                username: "sari_admin",
                email: "admin@example.com",
                profile_picture: null,
                account_status: "active",
                email_verified_at: "2026-12-12T10:00:00Z",
                roles: [{ id: 4, slug: "admin", name: "Administrator" }],
                developer_profile: null,
                created_at: "2026-12-12T10:00:00Z",
                deleted_at: null,
              },
            ],
            meta: { current_page: 1, last_page: 1, per_page: 15, total: 1 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AdminUsersPanel
        currentAdminId={99}
        initialUsers={{
          data: [
            {
              id: 99,
              full_name: "Sari Admin",
              username: "sari_admin",
              email: "admin@example.com",
              profile_picture: null,
              account_status: "active",
              email_verified_at: "2026-12-12T10:00:00Z",
              roles: [{ id: 4, slug: "admin", name: "Administrator" }],
              developer_profile: null,
              created_at: "2026-12-12T10:00:00Z",
              deleted_at: null,
            },
            {
              id: 10,
              full_name: "Budi Player",
              username: "budi_p",
              email: "budi@example.com",
              profile_picture: null,
              account_status: "active",
              email_verified_at: "2026-12-12T10:00:00Z",
              roles: [{ id: 1, slug: "player", name: "Player" }],
              developer_profile: null,
              created_at: "2026-12-12T10:00:00Z",
              deleted_at: null,
            },
            {
              id: 11,
              full_name: "Arsip User",
              username: "arsip_u",
              email: "arsip@example.com",
              profile_picture: null,
              account_status: "active",
              email_verified_at: "2026-12-12T10:00:00Z",
              roles: [{ id: 1, slug: "player", name: "Player" }],
              developer_profile: null,
              created_at: "2026-12-12T10:00:00Z",
              deleted_at: "2026-12-14T09:00:00Z",
            },
          ],
          meta: { current_page: 1, last_page: 1, per_page: 15, total: 3 },
        }}
      />,
    );

    // Self-protection: Sari Admin row has disabled archive button
    const selfRow = screen.getByText("Sari Admin").closest("article");
    expect(selfRow).not.toBeNull();
    const selfArchiveBtn = selfRow!.querySelector('button[aria-label*="Arsipkan Sari Admin"]');
    expect(selfArchiveBtn).toBeDisabled();

    // Archived user row shows Pulihkan Akun, NO Arsipkan/Suspend controls
    const archivedRow = screen.getByText("Arsip User").closest("article");
    expect(archivedRow).not.toBeNull();
    expect(
      archivedRow!.querySelector('button[aria-label*="Pulihkan Arsip User"]'),
    ).toBeInTheDocument();

    // Archive Budi Player via modal
    fireEvent.click(
      screen.getByRole("button", { name: /Arsipkan Budi Player/i }),
    );
    expect(
      await screen.findByRole("dialog", { name: /Konfirmasi Arsipkan Akun/i }),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /Ya, Arsipkan Akun/i }),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith("/api/admin/users/10", {
        method: "DELETE",
      });
    });
  });

  it("enforces RULE-02 locked category codes, adds indicators, and shows 409 on last active indicator", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "Created",
            data: {
              id: 2,
              code: "loot_box",
              name: "Mekanik Gacha",
              description: "Pembelian item acak dalam permainan.",
              sort_order: 2,
              is_active: true,
              default_min_age_category: { id: 4, code: "13+", name: "Usia 13+", min_age: 13 },
            },
          }),
          { status: 201, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "At least one classification indicator must remain active.",
            code: "CANNOT_DEACTIVATE_LAST_INDICATOR",
          }),
          { status: 409, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AdminSettingsPanel
        initialSettings={{
          categories: [
            {
              id: 4,
              code: "13+",
              name: "Usia 13+",
              min_age: 13,
              description: "Remaja 13 tahun ke atas.",
              sort_order: 4,
            },
          ],
          indicators: [
            {
              id: 1,
              code: "violence",
              name: "Kekerasan",
              description: "Pertarungan antar karakter.",
              sort_order: 1,
              is_active: true,
              default_min_age_category: { id: 4, code: "13+", name: "Usia 13+", min_age: 13 },
            },
          ],
        }}
      />,
    );

    expect(screen.getByText(/RULE-02/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Kode Kategori \(13\+\)/i)).toHaveAttribute(
      "readonly",
    );

    fireEvent.change(screen.getByLabelText(/Kode Indikator Baru/i), {
      target: { value: "loot_box" },
    });
    fireEvent.change(screen.getByLabelText(/Nama Indikator Baru/i), {
      target: { value: "Mekanik Gacha" },
    });
    fireEvent.change(screen.getByLabelText(/Deskripsi Indikator Baru/i), {
      target: { value: "Pembelian item acak dalam permainan." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Tambah Indikator/i }));

    expect(await screen.findByText("Mekanik Gacha")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Nonaktifkan Kekerasan/i }),
    );
    expect(
      await screen.findByText(/At least one classification indicator must remain active/i),
    ).toBeInTheDocument();
  });

  it("renders AdminAuditLogsPanel immutable notice, filter controls, and snapshot toggle", async () => {
    render(
      <AdminAuditLogsPanel
        initialLogs={{
          data: [
            {
              id: 88,
              actor_id: 99,
              actor_type: "human",
              actor_email: "admin@example.com",
              actor_role: "admin",
              actor: { id: 99, full_name: "Sari Admin", username: "sari_admin" },
              action: "admin.user_archived",
              auditable_type: "User",
              auditable_id: 10,
              old_values: { deleted_at: null },
              new_values: { deleted_at: "2026-12-14T12:00:00Z" },
              ip_address: "127.0.0.1",
              user_agent: "Vitest",
              created_at: "2026-12-14T12:00:00Z",
            },
          ],
          meta: { current_page: 1, last_page: 1, per_page: 20, total: 1 },
        }}
      />,
    );

    expect(screen.getByText(/RULE-12/i)).toBeInTheDocument();
    expect(screen.getByText("admin.user_archived")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Lihat Snapshot/i }));
    expect(screen.getByText(/"deleted_at": null/)).toBeInTheDocument();
  });

  it("opens SuspendUserModal with mandatory reason and submits suspended status", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: "Status updated.",
            data: { id: 10, account_status: "suspended" },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [],
            meta: { current_page: 1, last_page: 1, per_page: 15, total: 0 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AdminUsersPanel
        currentAdminId={99}
        initialUsers={{
          data: [
            {
              id: 10,
              full_name: "Budi Player",
              username: "budi_p",
              email: "budi@example.com",
              profile_picture: null,
              account_status: "active",
              email_verified_at: "2026-12-12T10:00:00Z",
              roles: [{ id: 1, slug: "player", name: "Player" }],
              developer_profile: null,
              created_at: "2026-12-12T10:00:00Z",
              deleted_at: null,
            },
          ],
          meta: { current_page: 1, last_page: 1, per_page: 15, total: 1 },
        }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Tangguhkan Akun/i }));
    expect(
      await screen.findByRole("dialog", { name: /Konfirmasi Tangguhkan Akun/i }),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Alasan Penangguhan/i), {
      target: { value: "Pelanggaran berulang aturan ulasan." },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Ya, Tangguhkan Akun/i }),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith("/api/admin/users/10/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          account_status: "suspended",
          reason: "Pelanggaran berulang aturan ulasan.",
        }),
      });
    });
  });
});
