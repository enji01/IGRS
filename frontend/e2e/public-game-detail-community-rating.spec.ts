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

test.describe("Issue #39 Public Game Detail & Community Rating E2E", () => {
  test.beforeEach(async ({ request, context }) => {
    const res = await request.post("http://127.0.0.1:4010/__test/reset");
    expect(res.ok()).toBe(true);
    await context.clearCookies();
  });

  test("navigates from catalog to /games/arena-samudra-18, verifies RULE-01/COI, rates & deletes cleanly", async ({
    page,
  }, testInfo) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    // 1. Navigate from /games card link to /games/arena-samudra-18
    await page.goto("/games");
    await page.getByRole("link", { name: "Arena Samudra 18" }).click();
    await page.waitForURL("**/games/arena-samudra-18");

    await expect(
      page.getByRole("heading", { name: "Arena Samudra 18" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Klasifikasi Usia Resmi IGRS/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Rating & Ulasan Pemain/i }),
    ).toBeVisible();
    await expect(page.getByText("Kekerasan")).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Masuk untuk Memberi Rating/i }),
    ).toHaveAttribute("href", "/login?redirect=%2Fgames%2Farena-samudra-18");

    // Screenshot gallery switch
    await page.getByRole("button", { name: /Lihat tangkapan layar 2/i }).click();
    await assertNoHorizontalOverflow(page);

    await page.screenshot({
      path: testInfo.outputPath(`game-detail-guest-${testInfo.project.name}.png`),
      fullPage: false,
    });

    // 2. Unreleased slug renders uniform anti-oracle not-found state
    await page.goto("/games/pendekar-majapahit-e2e");
    await expect(
      page.getByRole("heading", { name: /Game Tidak Ditemukan/i }),
    ).toBeVisible();
    await expect(page.getByText(/Pendekar Majapahit/i)).toHaveCount(0);

    // 3. Login as Player -> rate 5 aspects + review -> verify update & inline delete
    await loginAs(page, "player@example.com", "Password123");
    await page.goto("/games/arena-samudra-18");

    for (const aspect of ["Gameplay", "Visual", "Audio", "Cerita", "Nilai"]) {
      await page.getByRole("radio", { name: new RegExp(`^${aspect} skor 5 dari 5$`, "i") }).click();
    }
    await page.getByLabel(/Judul Ulasan/i).fill("Pertarungan Laut Terbaik");
    await page
      .getByRole("textbox", { name: /Ulasan Tertulis/i })
      .fill("Sistem kombat sangat responsif dan memicu adrenalin.");
    await page.getByRole("button", { name: /Kirim Rating/i }).click();

    await expect(
      page.getByText(/Rating dan ulasan Anda berhasil disimpan/i),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Pertarungan Laut Terbaik" }),
    ).toBeVisible();
    await expect(page.getByText("2 penilaian")).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.screenshot({
      path: testInfo.outputPath(`game-detail-rated-${testInfo.project.name}.png`),
      fullPage: true,
    });

    // Soft-delete rating inline
    await page.getByRole("button", { name: /Hapus Rating/i }).click();
    await page.getByRole("button", { name: /Ya, Hapus Rating/i }).click();
    await expect(page.getByText(/Rating Anda telah dihapus/i)).toBeVisible();
    await expect(page.getByText("1 penilaian")).toBeVisible();

    // 4. Owner Developer COI check (studio51@example.com owns studio 51)
    const origin = new URL(page.url()).origin;
    await page.request
      .post("/api/auth/logout", {
        headers: { Origin: origin },
      })
      .catch(() => {});
    await page.context().clearCookies();

    await loginAs(page, "studio51@example.com", "Password123");
    await page.goto("/games/arena-samudra-18");
    await expect(
      page.getByText(/Penilaian dinonaktifkan untuk akun Anda/i),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /Kirim Rating/i })).toHaveCount(0);
    await assertNoHorizontalOverflow(page);

    expect(consoleErrors).toEqual([]);
  });
});
