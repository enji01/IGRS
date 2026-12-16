import { expect, test, type Page } from "@playwright/test";

async function loginAs(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel(/Email/i).fill(email);
  await page.getByLabel(/Password/i).fill(password);
  await page.getByRole("button", { name: /Masuk/i }).click();
  await page.waitForURL("**/dashboard");
}

async function assertNoHorizontalOverflow(page: Page) {
  const hasOverflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  );
  expect(hasOverflow).toBe(false);
}

test.describe("Issue #31 Admin Governance Control Panel E2E", () => {
  test.beforeEach(async ({ request, context }) => {
    const res = await request.post("http://127.0.0.1:4010/__test/reset");
    expect(res.ok()).toBe(true);
    await context.clearCookies();
  });

  test("admin navigates /admin, /admin/users, /admin/settings, and /admin/audit-logs with RBAC and zero overflow", async ({
    page,
  }, testInfo) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    await loginAs(page, "admin@example.com", "Password123");
    await assertNoHorizontalOverflow(page);

    // Navigate from dashboard CTA to /admin
    await page.getByRole("link", { name: /Buka Panel Admin/i }).click();
    await page.waitForURL("**/admin");
    await expect(
      page.getByRole("heading", { name: /Dashboard Tata Kelola IGRS/i }),
    ).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.screenshot({
      path: testInfo.outputPath(`admin-dashboard-${testInfo.project.name}.png`),
      fullPage: false,
    });

    // Visit /admin/users, archive Demo Player, enable include_trashed & restore
    await page.getByRole("link", { name: /Pengguna & Peran/i }).click();
    await page.waitForURL("**/admin/users");
    await expect(
      page.getByRole("heading", { name: /Manajemen Pengguna & Peran/i }),
    ).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Self protection: Sari Admin archive button is disabled
    await expect(
      page.getByRole("button", { name: /Arsipkan Sari Admin/i }),
    ).toBeDisabled();

    // Suspend Demo Developer via mandatory reason modal
    await page.getByRole("button", { name: /Tangguhkan Akun/i }).first().click();
    await expect(
      page.getByRole("dialog", { name: /Konfirmasi Tangguhkan Akun/i }),
    ).toBeVisible();
    await page
      .getByLabel(/Alasan Penangguhan/i)
      .fill("Pelanggaran berulang uji E2E.");
    await page.getByRole("button", { name: /Ya, Tangguhkan Akun/i }).click();
    await expect(
      page.getByText(/diubah menjadi Ditangguhkan/i),
    ).toBeVisible();

    await page.getByRole("button", { name: /Arsipkan Demo Player/i }).click();
    await expect(
      page.getByRole("dialog", { name: /Konfirmasi Arsipkan Akun/i }),
    ).toBeVisible();
    await page.getByRole("button", { name: /Ya, Arsipkan Akun/i }).click();
    await expect(
      page.getByText(/Akun Demo Player berhasil diarsipkan/i),
    ).toBeVisible();

    await page.screenshot({
      path: testInfo.outputPath(`admin-users-${testInfo.project.name}.png`),
      fullPage: false,
    });

    // Include trashed and restore Arsip Test User
    await page.getByLabel(/Tampilkan akun terarsip/i).check();
    await expect(
      page.getByRole("button", { name: /Pulihkan Arsip Test User/i }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: /Pulihkan Arsip Test User/i })
      .click();
    await expect(
      page.getByText(/Akun Arsip Test User berhasil dipulihkan/i),
    ).toBeVisible();

    // Visit /admin/settings and create new indicator
    await page.getByRole("link", { name: /Pengaturan IGRS/i }).click();
    await page.waitForURL("**/admin/settings");
    await expect(
      page.getByRole("heading", { name: /Pengaturan Sistem IGRS/i }),
    ).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await expect(page.getByLabel(/Kode Kategori \(13\+\)/i)).toHaveAttribute(
      "readonly",
    );

    await page.getByLabel(/Kode Indikator Baru/i).fill("loot_box");
    await page.getByLabel(/Nama Indikator Baru/i).fill("Mekanik Gacha");
    await page
      .getByLabel(/Deskripsi Indikator Baru/i)
      .fill("Pembelian item acak dalam permainan.");
    await page.getByRole("button", { name: /Tambah Indikator/i }).click();
    await expect(page.getByText("Mekanik Gacha")).toBeVisible();

    await page.screenshot({
      path: testInfo.outputPath(`admin-settings-${testInfo.project.name}.png`),
      fullPage: false,
    });

    // Visit /admin/audit-logs and toggle JSON snapshot
    await page.getByRole("link", { name: /Audit Log/i }).click();
    await page.waitForURL("**/admin/audit-logs");
    await expect(
      page.getByRole("heading", { name: /Log Audit Sistem \(Immutable\)/i }),
    ).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await page.getByRole("button", { name: /Lihat Snapshot/i }).first().click();
    await expect(page.getByText(/Nilai Sebelumnya/i).first()).toBeVisible();

    await page.screenshot({
      path: testInfo.outputPath(`admin-audit-logs-${testInfo.project.name}.png`),
      fullPage: false,
    });

    expect(consoleErrors).toEqual([]);
  });

  test("denies non-admin player access to /admin", async ({ page }) => {
    await loginAs(page, "player@example.com", "Password123");
    await page.goto("/admin");
    await expect(
      page.getByText(/Akses Khusus Administrator/i),
    ).toBeVisible();
  });
});
