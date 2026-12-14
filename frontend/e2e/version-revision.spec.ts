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

test.describe("Issue #23 Version Management, Revision Flow & Release Visibility E2E", () => {
  test.beforeEach(async ({ request, context }) => {
    const res = await request.post("http://127.0.0.1:4010/__test/reset");
    expect(res.ok()).toBe(true);
    await context.clearCookies();
  });

  test("toggles release visibility, locks title on published Minor Patch submit, and creates Revision Draft Attempt #2", async ({
    page,
  }, testInfo) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    await loginAs(page, "versiondev@example.com", "Password123");
    await page.goto("/developer/games");
    await expect(page.getByText("Pendekar Majapahit E2E")).toBeVisible();
    await expect(page.getByText("Legenda Khatulistiwa Revisi")).toBeVisible();

    // 1. Open Versions & Release Manager for Pendekar Majapahit E2E (504)
    await page
      .locator("article")
      .filter({ hasText: "Pendekar Majapahit E2E" })
      .getByRole("link", { name: /Kelola Versi & Rilis/i })
      .click();
    await page.waitForURL("**/developer/games/504/versions");
    await expect(page.getByText("IGRS 13+").first()).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Toggle Unreleased -> Released
    await page.getByRole("button", { name: /Publikasikan ke Katalog/i }).click();
    await expect(page.getByText(/Tayang Publik \(Released\)/i)).toBeVisible();

    await page.screenshot({
      path: testInfo.outputPath(`versions-released-${testInfo.project.name}.png`),
      fullPage: false,
    });

    // Create Minor Patch v1.0.1 -> opens Wizard with title locked readOnly (RULE-03)
    await page.getByLabel(/Nomor Versi Baru/i).fill("1.0.1");
    await page
      .getByLabel(/Catatan Perubahan Versi/i)
      .fill("Perbaikan bug UIHUD dan kestabilan audio.");
    await page.getByRole("button", { name: /Buat Draft Versi Baru/i }).click();
    await page.waitForURL("**/developer/submissions/*/edit");

    await expect(page.getByLabel(/Judul Game/i)).toHaveAttribute("readonly", "");
    await expect(
      page.getByText(/Minor Patch \(Perbaikan Ringan\)/i),
    ).toBeVisible();

    // Go to Step 3, confirm cloned declaration accuracy, and submit Minor Patch -> WaitingForReview
    await page.getByRole("button", { name: /3\. Deklarasi & Submit/i }).click();
    await page.getByLabel(/Saya menyatakan seluruh deklarasi konten/i).check();
    await page.getByRole("button", { name: /Simpan Deklarasi Draft/i }).click();
    await expect(
      page.getByText(/Deklarasi konten berhasil disimpan/i),
    ).toBeVisible();

    await page.getByRole("button", { name: /Submit untuk Klasifikasi IGRS/i }).click();
    await page.getByRole("button", { name: /Ya, Kirim Pengajuan Resmi/i }).click();
    await expect(
      page.getByText(/Pembaruan Minor Patch melewati antrean pra-analisis AI/i),
    ).toBeVisible();

    // 2. Navigate back to /developer/games -> open Legenda Khatulistiwa Revisi (505) -> Buat Draft Perbaikan
    await page.goto("/developer/games/505/versions");
    await expect(
      page.getByText(/Mohon perbaiki screenshot HUD pertarungan./i),
    ).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.screenshot({
      path: testInfo.outputPath(`versions-revision-${testInfo.project.name}.png`),
      fullPage: false,
    });

    await page.getByRole("button", { name: /Buat Draft Perbaikan/i }).click();
    await page.waitForURL("**/developer/submissions/*/edit");
    await expect(page.getByText(/Percobaan #2/i)).toBeVisible();
    await expect(page.getByText("Draft", { exact: true }).first()).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });
});
