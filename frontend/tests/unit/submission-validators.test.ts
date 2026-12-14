import { describe, expect, it } from "vitest";
import {
  ASSET_RULES,
  createDraftGameSchema,
  updateDraftSubmissionSchema,
  upsertContentDeclarationSchema,
  validateAssetFileInput,
  validateCompleteDeclarationForSubmit,
} from "@/lib/validators/submission";

describe("Issue #13 Submission Validators", () => {
  it("validates Step 1 create and patch metadata payloads consistently with OpenAPI", () => {
    const invalidCreate = createDraftGameSchema.safeParse({
      title: "A",
      description: "Terlalu pendek",
      game_mode: "invalid_mode",
      primary_language: "Indonesian",
      genre_ids: [],
      platform_ids: [1],
    });
    expect(invalidCreate.success).toBe(false);

    const validCreate = createDraftGameSchema.safeParse({
      title: "  Nusantara Quest  ",
      description:
        "Game petualangan edukasi sejarah Nusantara untuk semua kalangan usia.",
      publisher_name: " ",
      game_mode: "single_player",
      primary_language: "Indonesian",
      genre_ids: [1, 2],
      platform_ids: [1],
      version_number: "   ",
      changelog: "",
    });
    expect(validCreate.success).toBe(true);
    if (validCreate.success) {
      expect(validCreate.data.title).toBe("Nusantara Quest");
      expect(validCreate.data.publisher_name).toBeNull();
      expect(validCreate.data.version_number).toBeNull();
    }

    expect(updateDraftSubmissionSchema.safeParse({}).success).toBe(false);
    expect(
      updateDraftSubmissionSchema.safeParse({ version_number: null }).success,
    ).toBe(false);
    expect(
      updateDraftSubmissionSchema.safeParse({ title: "Updated Title" }).success,
    ).toBe(true);
  });

  it("validates asset MIME allowlists, SVG blocking, audio browser aliases, and size quotas", () => {
    const svgFile = new File(["<svg></svg>"], "evil.svg", {
      type: "image/svg+xml",
    });
    expect(validateAssetFileInput("cover", svgFile).ok).toBe(false);

    const spoofedSvgFile = new File(["<svg></svg>"], "evil.svg", {
      type: "image/png",
    });
    expect(validateAssetFileInput("cover", spoofedSvgFile).ok).toBe(false);

    const oversizedCover = new File(
      [new Uint8Array(ASSET_RULES.cover.maxBytes + 1024)],
      "huge.png",
      { type: "image/png" },
    );
    expect(validateAssetFileInput("cover", oversizedCover).ok).toBe(false);

    const validPng = new File(["pngbytes"], "cover.png", { type: "image/png" });
    expect(validateAssetFileInput("cover", validPng).ok).toBe(true);

    // Browser MIME quirks for audio (.ogg as application/ogg, .mp3 as audio/mp3, empty MIME with .wav)
    const oggFile = new File(["ogg"], "bgm.ogg", { type: "application/ogg" });
    const mp3Alias = new File(["mp3"], "sfx.mp3", { type: "audio/mp3" });
    const unknownExtWav = new File(["wav"], "voice.wav", { type: "" });
    expect(validateAssetFileInput("audio", oggFile).ok).toBe(true);
    expect(validateAssetFileInput("audio", mp3Alias).ok).toBe(true);
    expect(validateAssetFileInput("audio", unknownExtWav).ok).toBe(true);

    const htmlAsPdf = new File(["<html></html>"], "gdd.html", {
      type: "text/html",
    });
    expect(validateAssetFileInput("document", htmlAsPdf).ok).toBe(false);
  });

  it("enforces declaration cross-field severity rules and active indicator completeness", () => {
    const badSeverity = upsertContentDeclarationSchema.safeParse({
      confirmed_accurate: false,
      details: [{ indicator_id: 1, is_present: true, severity: "none" }],
    });
    expect(badSeverity.success).toBe(false);

    const normalized = upsertContentDeclarationSchema.safeParse({
      confirmed_accurate: false,
      details: [{ indicator_id: 1, is_present: false, severity: "strong" }],
    });
    expect(normalized.success).toBe(true);
    if (normalized.success) {
      expect(normalized.data.details[0].severity).toBe("none");
    }

    expect(
      validateCompleteDeclarationForSubmit(
        {
          confirmed_accurate: true,
          details: [{ indicator_id: 1, is_present: false, severity: "none" }],
        },
        [1, 2],
      ),
    ).toMatch(/indikator/i);

    expect(
      validateCompleteDeclarationForSubmit(
        {
          confirmed_accurate: true,
          details: [
            { indicator_id: 1, is_present: false, severity: "none" },
            { indicator_id: 2, is_present: true, severity: "mild" },
          ],
        },
        [1, 2],
      ),
    ).toBeNull();
  });
});
