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

test.describe("Issue #27 In-App Notification Center, Developer Studio Hub & Submission Tracker E2E", () => {
  test.beforeEach(async ({ request, context }) => {
    const res = await request.post("http://127.0.0.1:4010/__test/reset");
    expect(res.ok()).toBe(true);
    await context.clearCookies();
  });

  test("navigates via NotificationBell popover, verifies Studio Hub KPIs, and inspects Submission Tracker with zero overflow", async ({
    page,
  }, testInfo) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    await loginAs(page, "versiondev@example.com", "Password123");
    await assertNoHorizontalOverflow(page);

    // 1. Header NotificationBell shows 2 unread notifications, opens cleanly, marks 1 read, navigates to tracker
    const bellButton = page.getByRole("button", {
      name: /Pusat Notifikasi \(2 belum dibaca\)/i,
    });
    await expect(bellButton).toBeVisible();
    await bellButton.click();

    const dialog = page.getByRole("dialog", { name: /Pusat Notifikasi/i });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByText(/Pengajuan Memerlukan Revisi — Legenda Khatulistiwa Revisi/i),
    ).toBeVisible();

    await page.screenshot({
      path: testInfo.outputPath(`notification-popover-${testInfo.project.name}.png`),
      fullPage: false,
    });

    await dialog.getByRole("button", { name: /Tandai Dibaca/i }).first().click();
    await expect(
      page.getByRole("button", { name: /Pusat Notifikasi \(1 belum dibaca\)/i }),
    ).toBeVisible();

    await dialog.getByRole("link", { name: /Buka Detail/i }).first().click();
    await page.waitForURL("**/developer/submissions/505");

    // 2. Verify Submission Tracker /developer/submissions/505
    await expect(
      page.getByRole("heading", { name: /Legenda Khatulistiwa Revisi/i }),
    ).toBeVisible();
    await expect(
      page.getByText(/Hasil Pra-Analisis AI \(Internal & Non-Resmi/i).first(),
    ).toBeVisible();
    await expect(
      page.getByText("Mohon perbaiki screenshot HUD pertarungan."),
    ).toBeVisible();
    await expect(
      page.getByText("Pengajuan dikirim untuk verifikasi IGRS"),
    ).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.screenshot({
      path: testInfo.outputPath(`submission-tracker-${testInfo.project.name}.png`),
      fullPage: false,
    });

    // 3. Visit Developer Studio Hub /developer
    await page.goto("/developer");
    await expect(
      page.getByRole("heading", { name: /Studio Hub & Progres Pengajuan IGRS/i }),
    ).toBeVisible();
    await expect(page.getByText("Total Game", { exact: true })).toBeVisible();
    await expect(page.getByText("Tayang Publik", { exact: true })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.screenshot({
      path: testInfo.outputPath(`developer-hub-${testInfo.project.name}.png`),
      fullPage: false,
    });

    // 4. Mark remaining notifications read in /dashboard#notifikasi
    await page.goto("/dashboard#notifikasi");
    const inboxSection = page.locator("#notifikasi");
    await expect(inboxSection).toBeVisible();
    await inboxSection.getByRole("button", { name: /Tandai Semua Dibaca/i }).click();
    await expect(
      inboxSection.getByText(/0 belum dibaca/i),
    ).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });
});
