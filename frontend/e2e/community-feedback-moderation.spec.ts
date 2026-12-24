import { expect, test, type Page } from "@playwright/test";

async function assertNoHorizontalOverflow(page: Page) {
  const hasOverflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  );
  expect(hasOverflow).toBe(false);
}

async function loginAs(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel(/Email/i).fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole("button", { name: /^Masuk$/i }).click();
  await page.waitForURL((url) => !url.pathname.endsWith("/login"));
}

test.describe("Issue #43 Community Feedback, Activity Hub & Moderation E2E", () => {
  test.beforeEach(async ({ request, context }) => {
    const res = await request.post("http://127.0.0.1:4010/__test/reset");
    expect(res.ok()).toBe(true);
    await context.clearCookies();
  });

  test("completes Player feedback/report -> /dashboard activity -> Evaluator triage -> Admin moderation across viewports", async ({
    page,
    context,
  }, testInfo) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    // 1. Anti-Oracle: unreleased slug returns uniform notFound for guest
    await page.goto("/games/pendekar-majapahit-e2e/feedback");
    await expect(
      page.getByRole("heading", { name: /Game Tidak Ditemukan/i }),
    ).toBeVisible();

    // 2. Guest deep-link to feedback report preserves query params on login redirect
    await page.goto(
      "/games/arena-samudra-18/feedback?tab=report&target=review&ratingId=1",
    );
    await page.waitForURL(/\/login\?redirect=/);
    expect(page.url()).toContain("ratingId%3D1");

    // 3. Player logs in, navigates from /games/arena-samudra-18 -> /games/arena-samudra-18/feedback
    await loginAs(page, "player@example.com", "Password123");
    await page.goto("/games/arena-samudra-18");

    // Footer review report link is visible for other user's review
    await expect(
      page.getByRole("link", { name: /Laporkan Ulasan/i }).first(),
    ).toBeVisible();

    await page
      .getByRole("link", { name: /Kirim Masukan Konten \/ Laporkan Game/i })
      .click();
    await page.waitForURL("**/games/arena-samudra-18/feedback");

    // Submit Content Feedback
    await page
      .getByLabel(/Deskripsi Masukan Konten/i)
      .fill("Adegan pertarungan kapal di babak 2 perlu dicek intensitasnya.");
    await page.getByLabel(/Catatan Bukti/i).fill("Babak 2 menit ke-05");
    await page.getByRole("button", { name: /Kirim Masukan Konten/i }).click();
    await expect(
      page.getByText(/Masukan konten berhasil dikirim/i),
    ).toBeVisible();

    // Switch to Report tab & report review #1
    await page.getByRole("tab", { name: /Laporkan Pelanggaran/i }).click();
    await page.getByRole("button", { name: /Ulasan Pemain Lain/i }).click();
    await page
      .getByLabel(/Deskripsi Laporan Pelanggaran/i)
      .fill("Ulasan terindikasi promosi spam situs pihak ketiga.");
    await page.getByRole("button", { name: /Kirim Laporan/i }).click();
    await expect(
      page.getByText(/Laporan komunitas berhasil dikirim/i),
    ).toBeVisible();

    await assertNoHorizontalOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath(`feedback-hub-${testInfo.project.name}.png`),
      fullPage: false,
    });

    // 4. Player visits /dashboard -> inspects PlayerActivityPanel tabs
    await page.goto("/dashboard");
    await expect(
      page.getByRole("heading", { name: /Aktivitas Komunitas & Rating Saya/i }),
    ).toBeVisible();
    await page.getByRole("tab", { name: /^Masukan Konten$/i }).click();
    await expect(
      page.getByText(/Adegan pertarungan kapal di babak 2/i),
    ).toBeVisible();
    await page.getByRole("tab", { name: /^Laporan Komunitas$/i }).click();
    await expect(
      page.getByText(/Ulasan terindikasi promosi spam/i),
    ).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.screenshot({
      path: testInfo.outputPath(`dashboard-activity-${testInfo.project.name}.png`),
      fullPage: false,
    });

    // 5. Evaluator logs in -> /evaluator -> resolves content feedback
    await context.clearCookies();
    await loginAs(page, "evaluator@igrs.test", "Password123");
    await page.goto("/evaluator");
    await expect(
      page.getByRole("heading", { name: /Tindak Lanjut Masukan Konten IGRS/i }),
    ).toBeVisible();
    await expect(
      page.getByText(/Adegan pertarungan kapal di babak 2/i).first(),
    ).toBeVisible();
    await page
      .getByLabel(/Catatan Resolusi Evaluator/i)
      .fill("Sudah dicek dan disesuaikan pada catatan indikator versi.");
    await page.getByRole("button", { name: /Tindak Lanjuti/i }).click();
    await expect(
      page.getByText(/Masukan konten berhasil diperbarui/i),
    ).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.screenshot({
      path: testInfo.outputPath(`evaluator-feedback-${testInfo.project.name}.png`),
      fullPage: false,
    });

    // 6. Admin logs in -> /admin/reports -> moderates & soft-deletes review
    await context.clearCookies();
    await loginAs(page, "admin@example.com", "Password123");
    await page.goto("/admin/reports");
    await expect(
      page.getByRole("heading", { name: /Moderasi Laporan Komunitas/i }),
    ).toBeVisible();
    await expect(
      page.getByText(/Ulasan terindikasi promosi spam/i).first(),
    ).toBeVisible();
    await page
      .getByLabel(/Catatan Resolusi Moderator/i)
      .fill("Ulasan spam telah dihapus sesuai pedoman komunitas IGRS.");
    await page.getByLabel(/Hapus ulasan terlapor \(Soft Delete\)/i).check();
    await page.getByRole("button", { name: /Selesaikan Laporan/i }).click();
    await expect(
      page.getByText(/Laporan komunitas berhasil diperbarui/i),
    ).toBeVisible();
    await expect(
      page.getByText(/Ulasan terlapor sudah disembunyikan/i),
    ).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.screenshot({
      path: testInfo.outputPath(`admin-reports-${testInfo.project.name}.png`),
      fullPage: false,
    });

    // 7. Player verifies redacted review indicator on /dashboard
    await context.clearCookies();
    await loginAs(page, "player@example.com", "Password123");
    await page.goto("/dashboard");
    await page.getByRole("tab", { name: /^Laporan Komunitas$/i }).click();
    await expect(
      page.getByText(/Ulasan disembunyikan oleh moderator/i),
    ).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });
});
