import { describe, expect, it } from "vitest";
import { sanitizeExternalHttpUrl } from "@/lib/external-url";
import {
  adminDeveloperQueueQuerySchema,
  developerProfileSubmissionSchema,
  developerProfileUpdateBffSchema,
  developerVerifiedContactsSchema,
  verifyDeveloperSchema,
} from "@/lib/validators/developer";

describe("sanitizeExternalHttpUrl (Issue #9 Website URL Sanitizer)", () => {
  it("allows valid http and https URLs up to 255 characters including localhost dev URLs", () => {
    expect(sanitizeExternalHttpUrl("https://garuda-games.example.com")).toBe(
      "https://garuda-games.example.com/",
    );
    expect(sanitizeExternalHttpUrl("  http://localhost:8080/portfolio  ")).toBe(
      "http://localhost:8080/portfolio",
    );
    expect(sanitizeExternalHttpUrl("https://studio.id/games?ref=igrs")).toBe(
      "https://studio.id/games?ref=igrs",
    );
  });

  it("blocks dangerous URI schemes, userinfo credentials, control characters, and >255 length", () => {
    const unsafeUrls = [
      null,
      undefined,
      "",
      "   ",
      "javascript:alert(1)",
      "JAVASCRIPT:alert(document.cookie)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "ftp://files.example.com/studio",
      "https://user:secret@studio.example.com",
      "https://studio.example.com/\npath",
      `https://studio.example.com/${"a".repeat(240)}`,
    ];

    for (const candidate of unsafeUrls) {
      expect(sanitizeExternalHttpUrl(candidate)).toBeNull();
    }
  });
});

describe("Developer Verification & Admin Queue Zod Schemas", () => {
  it("normalizes empty nullable fields to null on submission and requires core studio fields", () => {
    const parsed = developerProfileSubmissionSchema.safeParse({
      studio_name: "  Nusantara Interactive  ",
      country: "  Indonesia ",
      website_url: "   ",
      contact_email: "  CONTACT@NUSANTARA.ID ",
      contact_phone: "",
      supporting_document_note: "   ",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data).toEqual({
        studio_name: "Nusantara Interactive",
        country: "Indonesia",
        website_url: null,
        contact_email: "contact@nusantara.id",
        contact_phone: null,
        supporting_document_note: null,
      });
    }

    const unsafeWebsite = developerProfileSubmissionSchema.safeParse({
      studio_name: "Nusantara Interactive",
      country: "Indonesia",
      website_url: "javascript:alert(1)",
      contact_email: "contact@nusantara.id",
    });
    expect(unsafeWebsite.success).toBe(false);
  });

  it("restricts developerVerifiedContactsSchema to operational contact fields", () => {
    const parsed = developerVerifiedContactsSchema.safeParse({
      website_url: "",
      contact_email: "OPS@STUDIO.ID",
      contact_phone: " +62-812-0000 ",
      supporting_document_note: "NIB terlampir di catatan",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data).toEqual({
        website_url: null,
        contact_email: "ops@studio.id",
        contact_phone: "+62-812-0000",
        supporting_document_note: "NIB terlampir di catatan",
      });
    }
  });

  it("uses non-union developerProfileUpdateBffSchema that rejects empty objects and never strips invalid studio_name", () => {
    const emptyResult = developerProfileUpdateBffSchema.safeParse({});
    expect(emptyResult.success).toBe(false);

    const invalidResubmit = developerProfileUpdateBffSchema.safeParse({
      studio_name: "A",
      contact_email: "ops@studio.id",
    });
    expect(invalidResubmit.success).toBe(false);

    const validContactsOnly = developerProfileUpdateBffSchema.safeParse({
      website_url: "",
      contact_email: "OPS@STUDIO.ID",
    });
    expect(validContactsOnly.success).toBe(true);
    if (validContactsOnly.success) {
      expect(validContactsOnly.data).toEqual({
        website_url: null,
        contact_email: "ops@studio.id",
      });
    }
  });

  it("preprocesses null and empty query params on adminDeveloperQueueQuerySchema instead of coercing to 0", () => {
    const emptyQuery = adminDeveloperQueueQuerySchema.safeParse({
      verification_status: null,
      search: "  ",
      per_page: "",
      page: null,
    });
    expect(emptyQuery.success).toBe(true);
    if (emptyQuery.success) {
      expect(emptyQuery.data.page).toBeUndefined();
      expect(emptyQuery.data.per_page).toBeUndefined();
      expect(emptyQuery.data.verification_status).toBeUndefined();
      expect(emptyQuery.data.search).toBeUndefined();
    }

    const validQuery = adminDeveloperQueueQuerySchema.safeParse({
      verification_status: "verified",
      search: "Garuda",
      per_page: "25",
      page: "2",
    });
    expect(validQuery.success).toBe(true);
    if (validQuery.success) {
      expect(validQuery.data).toEqual({
        verification_status: "verified",
        search: "Garuda",
        per_page: 25,
        page: 2,
      });
    }

    const invalidPage = adminDeveloperQueueQuerySchema.safeParse({ page: "0" });
    expect(invalidPage.success).toBe(false);
  });

  it("requires at least 10 trimmed characters for rejection_reason on verifyDeveloperSchema", () => {
    expect(
      verifyDeveloperSchema.safeParse({ verification_status: "verified" }).success,
    ).toBe(true);

    expect(
      verifyDeveloperSchema.safeParse({
        verification_status: "rejected",
        rejection_reason: "          ",
      }).success,
    ).toBe(false);

    expect(
      verifyDeveloperSchema.safeParse({
        verification_status: "rejected",
        rejection_reason: "Dokumen legalitas studio belum lengkap.",
      }).success,
    ).toBe(true);
  });
});
