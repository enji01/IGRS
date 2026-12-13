import { expect, test, type Page } from "@playwright/test";

// 1x1 transparent PNG bytes so offline Chromium can load mocked external avatar URLs cleanly.
const ONE_BY_ONE_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
}

test.describe("Issue #5 Frontend Auth, BFF Session & Profile E2E", () => {
  test.beforeEach(async ({ request, context }) => {
    await request.post("http://127.0.0.1:4010/__test/reset");
    await context.clearCookies();
  });

  test("complete register, unverified resend, verify callback, HttpOnly login, anti-open-redirect, profile update, and logout", async ({
    page,
    context,
  }, testInfo) => {
    const consoleErrors: string[] = [];
    let allowExpected403Console = false;
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const text = msg.text();
        if (
          allowExpected403Console &&
          text.includes("status of 403 (Forbidden)")
        ) {
          return;
        }
        consoleErrors.push(text);
      }
    });
    page.on("pageerror", (err) => {
      consoleErrors.push(err.message);
    });

    await page.route("https://cdn.example.com/**", (route) => {
      route.fulfill({
        status: 200,
        contentType: "image/png",
        body: ONE_BY_ONE_PNG,
      });
    });

    // 1. Landing Portal Light-Only + Viewport-First & Above-the-Fold CTA check
    await page.goto("/");
    const landingHeading = page.getByRole("heading", { level: 1 });
    await expect(landingHeading).toBeVisible();
    await assertNoHorizontalOverflow(page);

    const primaryCta = page.getByRole("link", { name: /Masuk ke Portal/i });
    const ctaBox = await primaryCta.boundingBox();
    const viewportHeight = page.viewportSize()?.height ?? 680;
    expect(ctaBox).not.toBeNull();
    expect((ctaBox?.y ?? 0) + (ctaBox?.height ?? 0)).toBeLessThanOrEqual(
      viewportHeight,
    );

    const headerBox = await page.locator("header").boundingBox();
    const headingBox = await landingHeading.boundingBox();
    expect(headerBox).not.toBeNull();
    expect(headingBox).not.toBeNull();
    expect(headingBox?.y ?? 0).toBeGreaterThanOrEqual(
      (headerBox?.y ?? 0) + (headerBox?.height ?? 0),
    );

    await page.screenshot({
      path: testInfo.outputPath(`landing-viewport-${testInfo.project.name}.png`),
      fullPage: false,
    });

    // 2. Register new player
    await page.goto("/register");
    await assertNoHorizontalOverflow(page);

    await page.getByLabel(/Nama Lengkap/i).fill("Nadia Player");
    await page.getByLabel(/Username/i).fill("nadia_player");
    await page.getByLabel(/Email/i).fill("nadia@example.com");
    await page.getByLabel(/^Password$/i).fill("SecretPass123");
    await page.getByLabel(/Konfirmasi Password/i).fill("SecretPass123");
    await page.getByRole("button", { name: /Daftar Akun/i }).click();

    await expect(page.getByText(/periksa kotak masuk email/i)).toBeVisible();

    // 3. Attempting login before email verification shows quick resend button
    await page.goto("/login?redirect=https://evil.com");
    await assertNoHorizontalOverflow(page);

    allowExpected403Console = true;
    await page.getByLabel(/Email/i).fill("nadia@example.com");
    await page.getByLabel(/Password/i).fill("SecretPass123");
    await page.getByRole("button", { name: /Masuk/i }).click();

    const resendBtn = page.getByRole("button", {
      name: /Kirim Ulang Link Verifikasi/i,
    });
    await expect(resendBtn).toBeVisible();
    allowExpected403Console = false;
    await resendBtn.click();
    await expect(page.getByText(/tautan verifikasi/i)).toBeVisible();

    // 4. Open email verification callback preserving query params
    const validHash = "a".repeat(40);
    await page.goto(
      `/verify-email?id=2&hash=${validHash}&expires=1800000000&signature=valid-hmac`,
    );
    await expect(page.getByText(/Email Berhasil Diverifikasi/i)).toBeVisible();

    // 5. Login with unsafe external redirect -> must redirect safely to /dashboard
    await page.goto("/login?redirect=https://evil.com");
    await page.getByLabel(/Email/i).fill("nadia@example.com");
    await page.getByLabel(/Password/i).fill("SecretPass123");
    await page.getByRole("button", { name: /Masuk/i }).click();

    await page.waitForURL("**/dashboard");
    await expect(
      page.getByText("Nadia Player").filter({ visible: true }).first(),
    ).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.screenshot({
      path: testInfo.outputPath(`dashboard-viewport-${testInfo.project.name}.png`),
      fullPage: false,
    });

    // Click header navigation to /profile (Desktop) or navigate cleanly & verify header non-collision
    const headerProfileLink = page
      .locator("header")
      .getByRole("link", { name: /Nadia Player/i });
    if ((await headerProfileLink.count()) > 0 && (await headerProfileLink.isVisible())) {
      await headerProfileLink.click();
      await page.waitForURL("**/profile");
    } else {
      await page.goto("/profile");
    }

    const profileHeading = page.getByRole("heading", { level: 1 });
    await expect(profileHeading).toBeVisible();
    const profileHeaderBox = await page.locator("header").boundingBox();
    const profileHeadingBox = await profileHeading.boundingBox();
    expect(profileHeadingBox?.y ?? 0).toBeGreaterThanOrEqual(
      (profileHeaderBox?.y ?? 0) + (profileHeaderBox?.height ?? 0),
    );

    // 6. Verify HttpOnly cookie isolation and zero localStorage token leak
    const cookies = await context.cookies();
    const sessionCookie = cookies.find((c) => c.name === "igrs_auth_token");
    expect(sessionCookie).toBeDefined();
    expect(sessionCookie?.httpOnly).toBe(true);

    const localStorageLength = await page.evaluate(() => window.localStorage.length);
    expect(localStorageLength).toBe(0);

    // 7. Navigate to /profile, edit name + avatar URL, then clear avatar URL & update password
    await page.goto("/profile");
    await assertNoHorizontalOverflow(page);

    await page.getByLabel(/Nama Lengkap/i).fill("Nadia Verified");
    await page
      .getByLabel(/URL Foto Profil/i)
      .fill("https://cdn.example.com/avatars/nadia.png");
    await page
      .getByRole("button", { name: /Simpan Perubahan Profil/i })
      .click();

    await expect(page.getByText(/Profile updated successfully/i)).toBeVisible();
    const avatarImg = page
      .getByRole("img", { name: /Nadia Verified/i })
      .filter({ visible: true })
      .first();
    await expect(avatarImg).toHaveAttribute("referrerpolicy", "no-referrer");

    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: testInfo.outputPath(`profile-viewport-${testInfo.project.name}.png`),
      fullPage: false,
    });

    // Clear avatar explicitly
    await page.getByLabel(/URL Foto Profil/i).fill("");
    await page
      .getByRole("button", { name: /Simpan Perubahan Profil/i })
      .click();
    await expect(
      page.getByText("NV").filter({ visible: true }).first(),
    ).toBeVisible();

    // Rotate password
    await page.getByLabel(/Password Saat Ini/i).fill("SecretPass123");
    await page.getByLabel(/^Password Baru$/i).fill("NewSecret456");
    await page.getByLabel(/Konfirmasi Password Baru/i).fill("NewSecret456");
    await page.getByRole("button", { name: /Ubah Password/i }).click();
    await expect(
      page.getByText(/Password updated successfully/i),
    ).toBeVisible();

    // 8. Logout (open mobile menu first when responsive collapse hides desktop nav) & verify /profile is protected
    const visibleLogoutBtn = page
      .getByRole("button", { name: /Keluar/i })
      .filter({ visible: true })
      .first();

    if ((await visibleLogoutBtn.count()) === 0) {
      await page.getByRole("button", { name: /Buka menu navigasi/i }).click();
    }

    await visibleLogoutBtn.click();
    await page.waitForURL("**/login**");

    await page.goto("/profile");
    await page.waitForURL("**/login**");

    expect(consoleErrors).toEqual([]);
  });
});
