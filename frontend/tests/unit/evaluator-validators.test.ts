import { describe, expect, it } from "vitest";
import {
  evaluatorQueueQuerySchema,
  isSavedAssessmentComplete,
  normalizeQueueSearchParams,
  parseAiFindings,
  saveAssessmentSchema,
  storeDecisionSchema,
} from "@/lib/validators/evaluator";

describe("Evaluator Validators & Helpers (Issue #19)", () => {
  it("validates saveAssessmentSchema cross-field is_present vs severity", () => {
    const valid = saveAssessmentSchema.safeParse({
      recommended_category_id: 4,
      assessment_summary: "Pertarungan pedang fantasi sedang.",
      details: [
        {
          indicator_id: 1,
          is_present: true,
          severity: "moderate",
          evaluator_notes: "Tampak pada level 1.",
        },
        {
          indicator_id: 2,
          is_present: false,
          severity: "none",
          evaluator_notes: null,
        },
      ],
    });
    expect(valid.success).toBe(true);

    const invalid = saveAssessmentSchema.safeParse({
      recommended_category_id: 4,
      details: [
        {
          indicator_id: 1,
          is_present: true,
          severity: "none",
        },
      ],
    });
    expect(invalid.success).toBe(false);
  });

  it("enforces storeDecisionSchema rules: trims reason, requires age_category_id on approved, forbids it otherwise", () => {
    const okApprove = storeDecisionSchema.safeParse({
      decision: "approved",
      age_category_id: 4,
      decision_reason: "   Bukti video dan screenshot konsisten untuk 13+.   ",
    });
    expect(okApprove.success).toBe(true);
    if (okApprove.success) {
      expect(okApprove.data.decision_reason).toBe(
        "Bukti video dan screenshot konsisten untuk 13+.",
      );
    }

    const shortTrimmed = storeDecisionSchema.safeParse({
      decision: "approved",
      age_category_id: 4,
      decision_reason: "   pendek   ",
    });
    expect(shortTrimmed.success).toBe(false);

    const badRevisionWithCategory = storeDecisionSchema.safeParse({
      decision: "revision_required",
      age_category_id: 4,
      decision_reason: "Video gelap mohon perbaiki.",
    });
    expect(badRevisionWithCategory.success).toBe(false);

    const okRevision = storeDecisionSchema.safeParse({
      decision: "revision_required",
      age_category_id: null,
      decision_reason: "Video gameplay terlalu gelap mohon unggah ulang.",
    });
    expect(okRevision.success).toBe(true);
  });

  it("checks isSavedAssessmentComplete, queue query per_page<=50, SSR clamping, and parseAiFindings", () => {
    const indicators = [
      { id: 1, code: "violence", name: "Kekerasan", description: "", sort_order: 1, is_active: true, default_min_age_category: null },
      { id: 2, code: "horror_fear", name: "Horor", description: "", sort_order: 2, is_active: true, default_min_age_category: null },
    ];

    expect(isSavedAssessmentComplete(null, indicators)).toBe(false);
    expect(
      isSavedAssessmentComplete(
        {
          id: 9,
          submission_id: 1,
          evaluator_id: 5,
          recommended_category_id: 4,
          recommended_category: null,
          assessment_summary: null,
          started_at: "2026-12-14T00:00:00Z",
          completed_at: null,
          updated_at: "2026-12-14T00:00:00Z",
          details: [
            { id: 1, indicator_id: 1, is_present: true, severity: "mild", evaluator_notes: null },
          ],
        },
        indicators,
      ),
    ).toBe(false);

    expect(
      isSavedAssessmentComplete(
        {
          id: 9,
          submission_id: 1,
          evaluator_id: 5,
          recommended_category_id: 4,
          recommended_category: null,
          assessment_summary: null,
          started_at: "2026-12-14T00:00:00Z",
          completed_at: null,
          updated_at: "2026-12-14T00:00:00Z",
          details: [
            { id: 1, indicator_id: 1, is_present: true, severity: "mild", evaluator_notes: null },
            { id: 2, indicator_id: 2, is_present: false, severity: "none", evaluator_notes: null },
          ],
        },
        indicators,
      ),
    ).toBe(true);

    expect(evaluatorQueueQuerySchema.safeParse({ per_page: "51" }).success).toBe(false);
    expect(evaluatorQueueQuerySchema.safeParse({ status: "draft" }).success).toBe(false);
    expect(
      normalizeQueueSearchParams({ status: "invalid", page: "-3", per_page: "120" }),
    ).toEqual({
      status: "active",
      search: "",
      page: 1,
      per_page: 50,
    });

    const findings = parseAiFindings([
      {
        indicator_code: "violence",
        detected: true,
        severity: "moderate",
        confidence_score: 0.87,
        evidence_asset_ids: [101, "bad"],
        notes: "Pedang terdeteksi.",
      },
      "corrupt-entry",
    ]);
    expect(findings).toHaveLength(1);
    expect(findings[0].evidence_asset_ids).toEqual([101]);
    expect(findings[0].confidence_score).toBe(0.87);
  });
});
