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

test.describe("Issue #19 Evaluator Queue & Split-Screen Workbench E2E", () => {
  test.beforeEach(async ({ request, context }) => {
    const res = await request.post("http://127.0.0.1:4010/__test/reset");
    expect(res.ok()).toBe(true);
    await context.clearCookies();
  });

  test("enforces role gate, inspects media/AI evidence, claims submission, saves assessment, and publishes official 13+ rating", async ({
    page,
  }, testInfo) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    // 1. Non-evaluator (developer) sees 403 guard at /evaluator/queue
    await loginAs(page, "developer@example.com", "Password123");
    await page.goto("/evaluator/queue");
    await expect(
      page.getByText(/403 — Akses Terbatas Evaluator/i),
    ).toBeVisible();

    const menuBtn = page.getByRole("button", { name: /Buka menu navigasi/i });
    if (await menuBtn.isVisible()) {
      await menuBtn.click();
    }
    await page.getByRole("button", { name: /Keluar/i }).first().click();
    await page.waitForURL("**/login");

    // 2. Evaluator logs in -> Dashboard shows Evaluator CTA -> /evaluator/queue
    await loginAs(page, "evaluator@igrs.test", "Password123");
    await page.goto("/evaluator/queue");
    await expect(page.getByText("Ksatria Samudra E2E")).toBeVisible();
    await expect(page.getByText(/Pra-Rating AI: 13\+ \(Kepercayaan 87%\)/i)).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.screenshot({
      path: testInfo.outputPath(`evaluator-queue-${testInfo.project.name}.png`),
      fullPage: false,
    });

    // 3. Open Split-Screen Workbench for Ksatria Samudra E2E (502)
    await page.getByRole("link", { name: /Buka Workbench/i }).first().click();
    await page.waitForURL("**/evaluator/reviews/502");
    await expect(page.getByRole("button", { name: /Mulai Evaluasi/i })).toBeVisible();
    await expect(page.getByText("Garuda Nusantara Games").first()).toBeVisible();

    // 4. Inspect AI Pre-Rating tab & jump to evidence screenshot
    await page.getByRole("tab", { name: /Hasil AI Pre-Rating/i }).click();
    await expect(
      page.getByText(/Preliminary — Rekomendasi AI Internal/i),
    ).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.screenshot({
      path: testInfo.outputPath(`evaluator-workbench-ai-${testInfo.project.name}.png`),
      fullPage: false,
    });

    await page.getByRole("button", { name: /Lihat Bukti #912/i }).click();
    await expect(page.getByAltText("combat-evidence.png")).toHaveAttribute(
      "src",
      "/api/assets/912",
    );
    await expect(page.locator("video")).toHaveAttribute("src", "/api/assets/913");

    // 5. Claim submission -> save manual assessment -> approve 13+ via modal
    await page.getByRole("button", { name: /Mulai Evaluasi/i }).click();
    await expect(
      page.getByRole("button", { name: /Simpan Draf Penilaian/i }),
    ).toBeVisible();

    await page.getByLabel(/Ringkasan Temuan Evaluator/i).fill(
      "Video gameplay dan screenshot pedang sudah diverifikasi.",
    );
    await page.getByRole("button", { name: /Simpan Draf Penilaian/i }).click();
    await expect(
      page.getByText(/Draf penilaian manual berhasil disimpan/i),
    ).toBeVisible();

    await page.getByLabel(/Kategori Usia Resmi Keputusan/i).selectOption("4");
    await page
      .getByLabel(/Alasan Keputusan Resmi/i)
      .fill("Seluruh bukti konsisten dengan klasifikasi resmi IGRS 13+.");
    await page.getByRole("button", { name: /Terbitkan Keputusan/i }).click();

    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: /Ya, Tetapkan Keputusan/i }).click();

    await expect(
      page.getByText(/Keputusan resmi berhasil ditetapkan/i),
    ).toBeVisible();
    await expect(page.getByText("IGRS 13+").first()).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.screenshot({
      path: testInfo.outputPath(
        `evaluator-workbench-approved-${testInfo.project.name}.png`,
      ),
      fullPage: false,
    });

    expect(consoleErrors).toEqual([]);
  });
});
