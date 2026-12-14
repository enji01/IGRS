import { expect, test, type Page } from "@playwright/test";

async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
}

async function loginAs(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel(/Email/i).fill(email);
  await page.getByLabel(/Password/i).fill(password);
  await page.getByRole("button", { name: /Masuk/i }).click();
  await page.waitForURL("**/dashboard");
}

async function logout(page: Page) {
  const menuBtn = page.getByRole("button", { name: /Buka menu navigasi/i });
  if (await menuBtn.isVisible()) {
    await menuBtn.click();
  }
  await page.getByRole("button", { name: /Keluar/i }).first().click();
  await page.waitForURL("**/login");
}

test.describe("Issue #9 Developer Studio Registration & Admin Verification E2E", () => {
  test.beforeEach(async ({ request, context }) => {
    await request.post("http://127.0.0.1:4010/__test/reset");
    await context.clearCookies();
  });

  test("full lifecycle: 403 non-Admin guard, register studio, admin self-disable + reject modal, resubmit, approve, and verified readOnly contact update", async ({
    page,
  }, testInfo) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });
    page.on("pageerror", (err) => {
      consoleErrors.push(err.message);
    });

    // 1. Player logs in -> non-Admin guard at /admin/developers must return 403 Akses Terbatas
    await loginAs(page, "player@example.com", "Password123");
    await expect(
      page.getByRole("heading", { name: /Demo Player/i }),
    ).toBeVisible();
    expect(await page.evaluate(() => localStorage.length)).toBe(0);

    await page.goto("/admin/developers");
    await expect(page.getByText(/403|Akses Terbatas/i).first()).toBeVisible();
    await expect(page.getByText("Admin Self Studio")).not.toBeVisible();
    await assertNoHorizontalOverflow(page);

    // 2. Player navigates to /developer/register via dashboard card CTA and registers studio
    await page.goto("/dashboard");
    await page.getByRole("link", { name: /Daftarkan Studio/i }).click();
    await page.waitForURL("**/developer/register");
    await assertNoHorizontalOverflow(page);

    await page.getByLabel(/Nama Studio/i).fill("Garuda Indie Studio");
    await page.getByLabel(/Negara/i).fill("Indonesia");
    await page
      .getByLabel(/Website Studio/i)
      .fill("https://garuda.example.com");
    await page.getByLabel(/Email Kontak/i).fill("team@garuda.id");
    await page.getByLabel(/Telepon Kontak/i).fill("+62-812-9000");
    await page
      .getByLabel(/Catatan Dokumen Pendukung/i)
      .fill("NIB dan portofolio rilis tersedia.");

    await page.getByRole("button", { name: /Ajukan Profil Studio/i }).click();
    await expect(page.getByText(/Menunggu Verifikasi/i).first()).toBeVisible();
    await expect(page.getByLabel(/Nama Studio/i)).toBeDisabled();

    await page.screenshot({
      path: testInfo.outputPath(
        `developer-register-pending-${testInfo.project.name}.png`,
      ),
      fullPage: false,
    });

    await logout(page);

    // 3. Admin logs in -> verifies Admin Self Studio disabled + rejects Garuda Indie Studio via modal
    await loginAs(page, "admin@example.com", "Password123");
    await page.goto("/admin/developers");
    await assertNoHorizontalOverflow(page);

    await expect(page.getByText("Admin Self Studio")).toBeVisible();
    await expect(page.getByText("Garuda Indie Studio")).toBeVisible();
    await expect(page.getByText(/Butuh verifikasi Admin lain/i)).toBeVisible();

    await page.screenshot({
      path: testInfo.outputPath(`admin-queue-${testInfo.project.name}.png`),
      fullPage: false,
    });

    // Reject modal conditional unmount + validation + Escape dismiss check
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const rejectButtons = page.getByRole("button", { name: /^Tolak$/i });
    await expect(rejectButtons.first()).toBeDisabled();
    await rejectButtons.nth(1).click();

    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await rejectButtons.nth(1).click();
    await page
      .getByLabel(/Alasan Penolakan/i)
      .fill("Mohon lengkapi detail portofolio game.");
    await page.getByRole("button", { name: /Konfirmasi Penolakan/i }).click();

    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Garuda Indie Studio" }),
    ).not.toBeVisible();
    await logout(page);

    // 4. Player logs in -> sees Rejected reason, resubmits studio -> Pending
    await loginAs(page, "player@example.com", "Password123");
    await page.goto("/developer/register");
    await expect(
      page.getByText(/Mohon lengkapi detail portofolio game\./i),
    ).toBeVisible();

    await page
      .getByLabel(/Catatan Dokumen Pendukung/i)
      .fill("Sudah dilampirkan tautan build dan NIB.");
    await page
      .getByRole("button", { name: /Ajukan Ulang Verifikasi/i })
      .click();
    await expect(page.getByText(/Menunggu Verifikasi/i).first()).toBeVisible();
    await logout(page);

    // 5. Admin approves Garuda Indie Studio
    await loginAs(page, "admin@example.com", "Password123");
    await page.goto("/admin/developers");
    const approveButtons = page.getByRole("button", { name: /^Setujui$/i });
    await expect(approveButtons.first()).toBeDisabled();
    await approveButtons.nth(1).click();
    await expect(
      page.getByRole("heading", { name: "Garuda Indie Studio" }),
    ).not.toBeVisible();
    await logout(page);

    // 6. Player logs in -> sees Developer role badge, Verified readOnly studio_name/country, and updates operational contact
    await loginAs(page, "player@example.com", "Password123");
    await expect(
      page.getByText("Developer", { exact: true }).first(),
    ).toBeVisible();
    await page.goto("/developer/register");

    await expect(page.getByText(/Terverifikasi/i).first()).toBeVisible();
    const studioInput = page.getByLabel(/Nama Studio/i);
    await expect(studioInput).toHaveAttribute("readonly", "");
    await expect(studioInput).toBeEnabled();

    await page.getByLabel(/Email Kontak/i).fill("ops@garuda.id");
    await page.getByRole("button", { name: /Simpan Kontak Studio/i }).click();
    await expect(page.getByLabel(/Email Kontak/i)).toHaveValue("ops@garuda.id");
    await assertNoHorizontalOverflow(page);

    expect(consoleErrors).toEqual([]);
  });
});
