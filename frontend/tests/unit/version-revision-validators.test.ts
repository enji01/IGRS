import { describe, expect, it } from "vitest";
import {
  createGameVersionSchema,
  getReleaseStatusMeta,
  getVersionUpdateTypeLabel,
  hasActiveNonTerminalSubmission,
  updateGameReleaseStatusSchema,
  type DeveloperVersionSummary,
} from "@/lib/validators/submission";

describe("Issue #23 Version & Release Validators", () => {
  it("validates version creation schema and rejects initial_release or short changelog", () => {
    const validMinor = createGameVersionSchema.safeParse({
      version_number: " 1.0.1 ",
      update_type: "minor_patch",
      changelog: "Perbaikan crash ketika membuka menu pengaturan suara.",
      clone_latest_assets: true,
    });
    expect(validMinor.success).toBe(true);
    if (validMinor.success) {
      expect(validMinor.data.version_number).toBe("1.0.1");
    }

    const badType = createGameVersionSchema.safeParse({
      version_number: "2.0.0",
      update_type: "initial_release",
      changelog: "Coba kirim tipe initial_release lagi.",
    });
    expect(badType.success).toBe(false);

    const shortLog = createGameVersionSchema.safeParse({
      version_number: "2.0.0",
      update_type: "content_update",
      changelog: "Pendek",
    });
    expect(shortLog.success).toBe(false);
  });

  it("accepts YYYY-MM-DD release_date on updateGameReleaseStatusSchema", () => {
    const released = updateGameReleaseStatusSchema.safeParse({
      release_status: "released",
      release_date: "2026-12-14",
    });
    expect(released.success).toBe(true);

    const badDate = updateGameReleaseStatusSchema.safeParse({
      release_status: "released",
      release_date: "14/12/2026",
    });
    expect(badDate.success).toBe(false);
  });

  it("treats only approved and rejected as terminal in hasActiveNonTerminalSubmission and maps labels cleanly", () => {
    const closedVersions: DeveloperVersionSummary[] = [
      {
        id: 1,
        game_id: 10,
        version_number: "1.0.0",
        update_type: "initial_release",
        changelog: null,
        is_published_version: true,
        published_at: "2026-12-10T00:00:00Z",
        created_at: "2026-12-09T00:00:00Z",
        submissions: [
          {
            id: 100,
            game_version_id: 1,
            parent_submission_id: null,
            attempt_number: 1,
            status: "approved",
            assets_count: 2,
            submitted_at: "2026-12-09T01:00:00Z",
            created_at: "2026-12-09T00:00:00Z",
            updated_at: "2026-12-10T00:00:00Z",
          },
        ],
      },
    ];
    expect(hasActiveNonTerminalSubmission(closedVersions)).toBe(false);

    const revisionPending: DeveloperVersionSummary[] = [
      {
        ...closedVersions[0],
        submissions: [
          {
            ...closedVersions[0].submissions[0],
            status: "revision_required",
          },
        ],
      },
    ];
    expect(hasActiveNonTerminalSubmission(revisionPending)).toBe(true);
    expect(getVersionUpdateTypeLabel("minor_patch")).toContain("Minor Patch");
    expect(getReleaseStatusMeta("released").label).toContain("Tayang");
  });
});
