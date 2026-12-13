import { describe, expect, it } from "vitest";
import { sanitizeAvatarUrl } from "@/lib/avatar-url";
import { sanitizeRedirectPath } from "@/lib/redirect";
import {
  profileUpdateSchema,
  registerSchema,
  resetPasswordSchema,
} from "@/lib/validators/auth";

describe("sanitizeRedirectPath (Anti-Open-Redirect)", () => {
  it("accepts clean internal relative paths", () => {
    expect(sanitizeRedirectPath("/dashboard")).toBe("/dashboard");
    expect(sanitizeRedirectPath("/profile")).toBe("/profile");
    expect(sanitizeRedirectPath("/games/cyber-quest?tab=reviews")).toBe(
      "/games/cyber-quest?tab=reviews",
    );
  });

  it("blocks external protocols, protocol-relative, backslash, encoded bypasses, and auth loops", () => {
    const unsafeInputs = [
      null,
      undefined,
      "",
      "   ",
      "https://evil.com",
      "http://evil.com/dashboard",
      "javascript:alert(1)",
      "//evil.com",
      "///evil.com",
      "/\\evil.com",
      "\\evil.com",
      "/%2f/evil.com",
      "/%5cevil.com",
      "%2f%2fevil.com",
      "/\tevil.com",
      "/login",
      "/login?redirect=/profile",
      "/register",
      "/verify-email?id=1",
      "/forgot-password",
      "/reset-password",
      "/api/auth/session-clear",
    ];

    for (const candidate of unsafeInputs) {
      expect(sanitizeRedirectPath(candidate)).toBe("/dashboard");
    }
  });
});

describe("sanitizeAvatarUrl (D3-B Strict External Guard)", () => {
  it("allows valid https and http public avatar URLs up to 255 characters including fc/fd-prefixed domains", () => {
    expect(sanitizeAvatarUrl("https://cdn.example.com/avatars/u1.png")).toBe(
      "https://cdn.example.com/avatars/u1.png",
    );
    expect(sanitizeAvatarUrl("  http://images.example.org/u1.jpg  ")).toBe(
      "http://images.example.org/u1.jpg",
    );
    expect(sanitizeAvatarUrl("https://fcdn.example.com/avatar.png")).toBe(
      "https://fcdn.example.com/avatar.png",
    );
    expect(sanitizeAvatarUrl("https://fdroid.org/icon.png")).toBe(
      "https://fdroid.org/icon.png",
    );
  });

  it("rejects empty values, dangerous schemes, >255 length, userinfo, control chars, and private/loopback hosts", () => {
    const unsafeUrls = [
      null,
      undefined,
      "",
      "   ",
      "javascript:alert(1)",
      "data:image/png;base64,AAA",
      "ftp://cdn.example.com/a.png",
      `https://cdn.example.com/${"a".repeat(240)}.png`,
      "https://user:pass@cdn.example.com/a.png",
      "https://cdn.example.com/a\n.png",
      "http://localhost:8000/avatar.png",
      "http://127.0.0.1:8000/avatar.png",
      "http://169.254.169.254/latest/meta-data",
      "http://10.0.0.5/avatar.png",
      "http://192.168.1.10/avatar.png",
      "http://172.16.0.1/avatar.png",
      "http://[::1]/avatar.png",
      "http://[fc00::1]/avatar.png",
      "http://[fd12:3456::1]/avatar.png",
      "http://[fe80::1]/avatar.png",
    ];

    for (const url of unsafeUrls) {
      expect(sanitizeAvatarUrl(url)).toBeNull();
    }
  });
});

describe("zod auth and profile schemas (Contract Parity)", () => {
  it("validates register username alpha_dash and password complexity", () => {
    const invalid = registerSchema.safeParse({
      full_name: "Raka",
      username: "raka invalid!",
      email: "  RAKA@Example.com ",
      password: "onlyletters",
      password_confirmation: "mismatch",
    });

    expect(invalid.success).toBe(false);
    if (!invalid.success) {
      const fields = invalid.error.flatten().fieldErrors;
      expect(fields.username).toBeDefined();
      expect(fields.password).toBeDefined();
      expect(fields.password_confirmation).toBeDefined();
    }

    const valid = registerSchema.safeParse({
      full_name: "  Raka Pratama ",
      username: "raka_player-1",
      email: "  RAKA@Example.com ",
      password: "Password123",
      password_confirmation: "Password123",
    });

    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.email).toBe("raka@example.com");
      expect(valid.data.full_name).toBe("Raka Pratama");
    }
  });

  it("normalizes empty profile_picture string to null and rejects unsafe URLs or >255 chars", () => {
    const cleared = profileUpdateSchema.safeParse({
      full_name: "Raka Baru",
      profile_picture: "   ",
    });

    expect(cleared.success).toBe(true);
    if (cleared.success) {
      expect(cleared.data.profile_picture).toBeNull();
    }

    const trimmed = profileUpdateSchema.safeParse({
      full_name: "Raka Baru",
      profile_picture: "  https://cdn.example.com/avatars/clean.png  ",
    });

    expect(trimmed.success).toBe(true);
    if (trimmed.success) {
      expect(trimmed.data.profile_picture).toBe(
        "https://cdn.example.com/avatars/clean.png",
      );
    }

    const privateIp = profileUpdateSchema.safeParse({
      full_name: "Raka Baru",
      profile_picture: "http://127.0.0.1:8000/img.png",
    });
    expect(privateIp.success).toBe(false);

    const tooLong = profileUpdateSchema.safeParse({
      full_name: "Raka Baru",
      profile_picture: `https://cdn.example.com/${"x".repeat(240)}.png`,
    });
    expect(tooLong.success).toBe(false);

    const validReset = resetPasswordSchema.safeParse({
      token: "abc",
      email: "user@example.com",
      password: "NewPassword123",
      password_confirmation: "NewPassword123",
    });
    expect(validReset.success).toBe(true);
  });
});
