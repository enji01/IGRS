import { expect, test, type Page } from "@playwright/test";

const TINY_PNG_BUFFER = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64",
);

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

test.describe("Issue #13 Developer Games List & 3-Step Submission Wizard E2E", () => {
  test.beforeEach(async ({ request, context }) => {
    await request.post("http://127.0.0.1:4010/__test/reset");
    await context.clearCookies();
  });

  test("pending developer drafts, uploads private assets via proxy, tests RULE-07 gate, deletes draft, and verified developer submits", async ({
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

    // 1. Register pending studio as player and create Draft via /developer/games/new
    await loginAs(page, "player@example.com", "Password123");
    await page.goto("/developer/games");
    await expect(screenOrText(page, /Profil Studio Belum Terdaftar/i)).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Register studio quickly
    await page.goto("/developer/register");
    await page.getByLabel(/Nama Studio/i).fill("Pendekar Studio");
    await page.getByLabel(/Negara/i).fill("Indonesia");
    await page.getByLabel(/Email Kontak/i).fill("studio@pendekar.id");
    await page.getByRole("button", { name: /Ajukan Profil Studio/i }).click();
    await expect(page.getByText(/Menunggu Verifikasi/i).first()).toBeVisible();

    // Navigate to /developer/games -> Empty state -> /developer/games/new
    await page.goto("/developer/games");
    await expect(page.getByText(/Belum Ada Pengajuan Game/i)).toBeVisible();
    await page.getByRole("link", { name: /Buat Pengajuan Baru/i }).first().click();
    await page.waitForURL("**/developer/games/new");
    await assertNoHorizontalOverflow(page);

    await page.getByLabel(/Judul Game/i).fill("Garuda Chronicles");
    await page
      .getByLabel(/Deskripsi Game/i)
      .fill("Petualangan RPG klasik Nusantara dengan latar mitologi epik.");
    await page.getByLabel(/Bahasa Utama/i).fill("Indonesian");
    await page.getByRole("checkbox", { name: "Action" }).check();
    await page.getByRole("checkbox", { name: /PC/i }).check();
    await page.getByRole("button", { name: /Simpan & Lanjut ke Upload Aset/i }).click();

    await page.waitForURL("**/developer/submissions/*/edit?step=2");
    await assertNoHorizontalOverflow(page);

    // 2. Step 2: Upload Cover and Screenshot -> preview served via /api/assets/*
    const coverInput = page.getByTestId("asset-input-cover");
    await coverInput.setInputFiles({
      name: "cover.png",
      mimeType: "image/png",
      buffer: TINY_PNG_BUFFER,
    });
    await expect(page.getByText("cover.png")).toBeVisible();

    const screenshotInput = page.getByTestId("asset-input-screenshot");
    await screenshotInput.setInputFiles({
      name: "shot1.png",
      mimeType: "image/png",
      buffer: TINY_PNG_BUFFER,
    });
    await expect(page.getByText("shot1.png")).toBeVisible();

    await page.screenshot({
      path: testInfo.outputPath(`wizard-step2-${testInfo.project.name}.png`),
      fullPage: false,
    });

    // 3. Step 3: Fill declaration and verify RULE-07 blocks Submit while pending
    await page.getByRole("button", { name: /Lanjut ke Deklarasi/i }).click();
    await expect(page.getByText(/Studio Anda Belum Diverifikasi/i)).toBeVisible();
    await page.getByLabel(/Saya menyatakan seluruh deklarasi konten/i).check();
    await page.getByRole("button", { name: /Simpan Deklarasi Draft/i }).click();
    await expect(page.getByText(/Deklarasi konten berhasil disimpan/i)).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Submit untuk Klasifikasi IGRS/i }),
    ).toBeDisabled();

    await page.screenshot({
      path: testInfo.outputPath(`wizard-step3-pending-${testInfo.project.name}.png`),
      fullPage: false,
    });

    // 4. Verified seeded developer logs in, deletes a throwaway draft, and submits the complete draft
    const menuBtn = page.getByRole("button", { name: /Buka menu navigasi/i });
    if (await menuBtn.isVisible()) {
      await menuBtn.click();
    }
    await page.getByRole("button", { name: /Keluar/i }).first().click();
    await page.waitForURL("**/login");

    await loginAs(page, "developer@example.com", "Password123");
    await page.goto("/developer/games");
    await expect(page.getByText("Pendekarverified Draft")).toBeVisible();
    await expect(page.getByText("Draft Uji Hapus")).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.screenshot({
      path: testInfo.outputPath(`developer-games-list-${testInfo.project.name}.png`),
      fullPage: false,
    });

    // Hard delete second draft via DeleteDraftModal
    await page.getByRole("button", { name: /Hapus Draft/i }).nth(1).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: /Ya, Hapus Permanen/i }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(
      page.getByText(/Draft "Draft Uji Hapus" berhasil dihapus permanen/i),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Draft Uji Hapus" }),
    ).toHaveCount(0);

    await page.getByRole("link", { name: /Lanjutkan Draft/i }).first().click();
    await page.waitForURL("**/developer/submissions/*/edit**");
    await page.getByRole("button", { name: /3\. Deklarasi/i }).click();
    await page.getByRole("button", { name: /Submit untuk Klasifikasi IGRS/i }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: /Ya, Kirim Pengajuan Resmi/i }).click();
    await expect(
      page.getByText(/Pengajuan Terkunci \(Read-Only\)/i),
    ).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });
});

function screenOrText(page: Page, pattern: RegExp) {
  return page.getByText(pattern).first();
}
