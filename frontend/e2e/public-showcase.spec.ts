import { expect, test, type Page } from "@playwright/test";

async function assertNoHorizontalOverflow(page: Page) {
  const hasOverflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  );
  expect(hasOverflow).toBe(false);
}

test.describe("Issue #35 Public Landing Showcase, Catalog, Rating Guide & FAQ E2E", () => {
  test.beforeEach(async ({ request, context }) => {
    const res = await request.post("http://127.0.0.1:4010/__test/reset");
    expect(res.ok()).toBe(true);
    await context.clearCookies();
  });

  test("browses /, /games live search & multi-filter 18+, /rating-guide, and /about with zero overflow", async ({
    page,
  }, testInfo) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    // 1. Landing page / shows Masuk ke Portal above fold, live stats, and featured released games
    await page.goto("/");
    const primaryCta = page.getByRole("link", { name: /Masuk ke Portal/i });
    await expect(primaryCta).toBeVisible();
    const ctaBox = await primaryCta.boundingBox();
    const vh = page.viewportSize()?.height ?? 680;
    expect(ctaBox).not.toBeNull();
    expect((ctaBox?.y ?? 0) + (ctaBox?.height ?? 0)).toBeLessThanOrEqual(vh);

    await expect(
      page.getByRole("heading", { name: "Rimba Edukasi Nusantara" }),
    ).toBeVisible();
    // Unreleased game MUST never appear on landing or catalog
    await expect(
      page.getByRole("heading", { name: "Pendekar Majapahit E2E" }),
    ).toHaveCount(0);
    await assertNoHorizontalOverflow(page);

    await page.screenshot({
      path: testInfo.outputPath(`public-landing-${testInfo.project.name}.png`),
      fullPage: false,
    });

    // 2. Navigate to /games catalog, filter 18+ checkbox, search, and verify proxy image
    await page.getByRole("link", { name: /Jelajahi Katalog Game/i }).click();
    await page.waitForURL("**/games");
    await expect(
      page.getByRole("heading", { name: /Katalog Game Publik IGRS/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Rimba Edukasi Nusantara" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Arena Samudra 18" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Pendekar Majapahit E2E" }),
    ).toHaveCount(0);

    const coverImg = page.getByRole("img", { name: /Sampul Arena Samudra 18/i });
    await expect(coverImg).toHaveAttribute("src", "/api/public/assets/926");
    await assertNoHorizontalOverflow(page);

    // Filter 18+ and verify URL encoding & filtered list
    await page.getByRole("checkbox", { name: /18\+/i }).check();
    await expect(
      page.getByRole("heading", { name: "Rimba Edukasi Nusantara" }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Arena Samudra 18" }),
    ).toBeVisible();

    await page.screenshot({
      path: testInfo.outputPath(`public-catalog-${testInfo.project.name}.png`),
      fullPage: false,
    });

    // Live search yielding empty + Reset Filter
    await page.getByLabel(/Cari Judul Game atau Studio/i).fill("TidakAdaGameIni");
    await expect(
      page.getByText(/Tidak ada game yang cocok/i),
    ).toBeVisible();
    await page.getByRole("button", { name: /Reset Filter/i }).first().click();
    await expect(
      page.getByRole("heading", { name: "Rimba Edukasi Nusantara" }),
    ).toBeVisible();

    // 3. Visit /rating-guide
    await page.goto("/rating-guide");
    await expect(
      page.getByRole("heading", { name: /Panduan Klasifikasi Usia IGRS/i }),
    ).toBeVisible();
    await expect(page.getByText("Simulasi Sistem Pendukung Klasifikasi Usia Game Indonesia")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Semua Umur" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Kekerasan" }),
    ).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.screenshot({
      path: testInfo.outputPath(`public-rating-guide-${testInfo.project.name}.png`),
      fullPage: false,
    });

    // 4. Visit /about FAQ accordion
    await page.goto("/about");
    await expect(
      page.getByRole("heading", { name: /Tentang Portal & FAQ IGRS/i }),
    ).toBeVisible();
    const faqBtn = page.getByRole("button", {
      name: /Apa perbedaan antara Pra-Analisis AI/i,
    });
    await faqBtn.click();
    await expect(faqBtn).toHaveAttribute("aria-expanded", "true");
    await assertNoHorizontalOverflow(page);

    await page.screenshot({
      path: testInfo.outputPath(`public-about-${testInfo.project.name}.png`),
      fullPage: false,
    });

    expect(consoleErrors).toEqual([]);
  });

  test("keeps navbar collision-free when multi-role Admin+Developer logs in", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel(/Email/i).fill("admin@example.com");
    await page.getByLabel(/Password/i).fill("Password123");
    await page.getByRole("button", { name: /Masuk/i }).click();
    await page.waitForURL("**/dashboard");

    await assertNoHorizontalOverflow(page);
    await page.goto("/games");
    await expect(
      page.getByRole("heading", { name: /Katalog Game Publik IGRS/i }),
    ).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });
});
