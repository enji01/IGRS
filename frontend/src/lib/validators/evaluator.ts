import { z } from "zod";
import type { components } from "@/types/openapi";
import type {
  ClassificationIndicatorItem,
  ContentSeverity,
  GameAssetItem,
  SubmissionDetail,
  SubmissionStatus,
} from "@/lib/validators/submission";

export type OpenApiClassificationCategory =
  components["schemas"]["ClassificationCategoryResource"];
export type OpenApiAiResult = components["schemas"]["AiResultResource"];
export type OpenApiRatingDecision =
  components["schemas"]["RatingDecisionResource"];
export type OpenApiEvaluatorQueueItem =
  components["schemas"]["EvaluatorQueueItemResource"];

export type AgeCategoryCode = "SU" | "3+" | "7+" | "13+" | "15+" | "18+";
export type EvaluatorQueueStatusFilter =
  | "active"
  | "waiting_for_review"
  | "ai_unavailable"
  | "under_evaluation"
  | "revision_required"
  | "approved"
  | "rejected"
  | "all";
export type EvaluatorDecisionType =
  | "approved"
  | "revision_required"
  | "rejected";

export interface ClassificationCategoryItem {
  id: number;
  code: string;
  name: string;
  min_age: number;
  description: string;
  sort_order: number;
}

export interface EvaluatorActorSummary {
  id: number;
  full_name: string;
  username: string;
}

export interface EvaluatorStudioSummary {
  id: number;
  studio_name: string;
  country: string;
  verification_status: string;
  deleted_at: string | null;
}

export interface EvaluationDetailItem {
  id: number;
  indicator_id: number;
  is_present: boolean;
  severity: ContentSeverity;
  evaluator_notes: string | null;
  indicator?: ClassificationIndicatorItem | null;
}

export interface EvaluationItem {
  id: number;
  submission_id: number;
  evaluator_id: number;
  evaluator?: EvaluatorActorSummary | null;
  recommended_category_id: number | null;
  recommended_category?: ClassificationCategoryItem | null;
  assessment_summary: string | null;
  started_at: string | null;
  completed_at: string | null;
  details?: EvaluationDetailItem[];
  updated_at: string | null;
}

export interface AiFindingItem {
  indicator_code: string;
  detected: boolean;
  severity: ContentSeverity;
  confidence_score: number;
  evidence_asset_ids: number[];
  notes: string;
}

export interface AiResultItem {
  id: number;
  submission_id: number;
  status: string;
  recommended_category_id: number | null;
  recommended_age_code: string | null;
  overall_confidence: number | null;
  ai_provider: string;
  ai_model_version: string;
  uncertainty_notes: string | null;
  requires_human_review: boolean;
  findings: AiFindingItem[];
  analyzed_at: string | null;
  updated_at: string | null;
}

export interface RatingDecisionItem {
  id: number;
  submission_id: number;
  evaluation_id: number | null;
  version_number: string | null;
  attempt_number: number | null;
  decided_by: number;
  decider?: EvaluatorActorSummary | null;
  decision: EvaluatorDecisionType;
  age_category?: ClassificationCategoryItem | null;
  decision_reason: string;
  ai_agreed: boolean | null;
  decided_at: string | null;
}

export interface EvaluatorSubmissionDetail extends SubmissionDetail {
  game_version?: SubmissionDetail["game_version"] & {
    game?: NonNullable<SubmissionDetail["game_version"]>["game"] & {
      official_age_category?: ClassificationCategoryItem | null;
      developer_profile?: EvaluatorStudioSummary | null;
    };
  };
  assets?: GameAssetItem[];
  ai_result?: AiResultItem | null;
  evaluation?: EvaluationItem | null;
}

export interface EvaluatorWorkbenchBundle {
  submission: EvaluatorSubmissionDetail;
  evaluation: EvaluationItem | null;
  decision_history: RatingDecisionItem[];
  categories: ClassificationCategoryItem[];
  indicators: ClassificationIndicatorItem[];
}

export interface EvaluatorQueueItem {
  submission_id: number;
  status: SubmissionStatus;
  attempt_number: number;
  submitted_at: string | null;
  game: {
    id: number;
    title: string;
    slug: string;
    game_mode: string;
    official_age_category: ClassificationCategoryItem | null;
  } | null;
  version: {
    id: number;
    version_number: string;
    update_type: string;
  } | null;
  studio: EvaluatorStudioSummary | null;
  ai_status: string | null;
  ai_recommended_age_code: string | null;
  ai_confidence: number | null;
  assigned_evaluator: EvaluatorActorSummary | null;
  started_at: string | null;
}

export interface EvaluatorQueueResponse {
  data: EvaluatorQueueItem[];
  links: {
    first: string | null;
    last: string | null;
    prev: string | null;
    next: string | null;
  };
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

export interface EvaluatorQueueFilters {
  status: EvaluatorQueueStatusFilter;
  search: string;
  page: number;
  per_page: number;
}

const VALID_QUEUE_STATUSES: readonly EvaluatorQueueStatusFilter[] = [
  "active",
  "waiting_for_review",
  "ai_unavailable",
  "under_evaluation",
  "revision_required",
  "approved",
  "rejected",
  "all",
];

export const evaluatorQueueQuerySchema = z.object({
  status: z
    .enum([
      "active",
      "waiting_for_review",
      "ai_unavailable",
      "under_evaluation",
      "revision_required",
      "approved",
      "rejected",
      "all",
    ])
    .optional(),
  search: z.string().trim().max(100, "Kata kunci maksimal 100 karakter.").optional(),
  page: z.coerce
    .number()
    .int()
    .min(1, "Nomor halaman minimal 1.")
    .max(10000, "Nomor halaman terlalu besar.")
    .optional(),
  per_page: z.coerce
    .number()
    .int()
    .min(1, "Ukuran halaman minimal 1.")
    .max(50, "Ukuran halaman maksimal 50.")
    .optional(),
});

export function normalizeQueueSearchParams(
  raw: Record<string, string | string[] | undefined>,
): EvaluatorQueueFilters {
  const pickString = (value: string | string[] | undefined): string =>
    typeof value === "string" ? value.trim() : "";

  const statusCandidate = pickString(raw.status).toLowerCase();
  const status = VALID_QUEUE_STATUSES.includes(
    statusCandidate as EvaluatorQueueStatusFilter,
  )
    ? (statusCandidate as EvaluatorQueueStatusFilter)
    : "active";

  const search = pickString(raw.search).slice(0, 100);
  const parsedPage = Number.parseInt(pickString(raw.page), 10);
  const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  const parsedPerPage = Number.parseInt(pickString(raw.per_page), 10);
  const per_page = Number.isFinite(parsedPerPage)
    ? Math.min(Math.max(parsedPerPage, 1), 50)
    : 15;

  return { status, search, page, per_page };
}

export const assessmentDetailInputSchema = z
  .object({
    indicator_id: z.number().int().positive(),
    is_present: z.boolean(),
    severity: z.enum(["none", "mild", "moderate", "strong"]),
    evaluator_notes: z
      .string()
      .trim()
      .max(1000, "Catatan evaluator per indikator maksimal 1000 karakter.")
      .nullable()
      .optional(),
  })
  .superRefine((detail, ctx) => {
    if (detail.is_present && detail.severity === "none") {
      ctx.addIssue({
        code: "custom",
        path: ["severity"],
        message: 'Tingkat keparahan wajib dipilih bila indikator ditandai "Ada".',
      });
    }
  });

export const saveAssessmentSchema = z.object({
  recommended_category_id: z.number().int().positive().nullable().optional(),
  assessment_summary: z
    .string()
    .trim()
    .max(5000, "Ringkasan penilaian maksimal 5000 karakter.")
    .nullable()
    .optional(),
  details: z
    .array(assessmentDetailInputSchema)
    .min(1, "Minimal 1 indikator harus disertakan dalam penilaian manual."),
});

export const storeDecisionSchema = z
  .object({
    decision: z.enum(["approved", "revision_required", "rejected"]),
    age_category_id: z.number().int().positive().nullable().optional(),
    decision_reason: z
      .string()
      .trim()
      .min(10, "Alasan keputusan resmi wajib diisi minimal 10 karakter.")
      .max(5000, "Alasan keputusan maksimal 5000 karakter."),
  })
  .superRefine((payload, ctx) => {
    if (
      payload.decision === "approved" &&
      (payload.age_category_id === null || payload.age_category_id === undefined)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["age_category_id"],
        message: "Pilih kategori usia IGRS resmi sebelum menyetujui game.",
      });
    }

    if (
      payload.decision !== "approved" &&
      payload.age_category_id !== null &&
      payload.age_category_id !== undefined
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["age_category_id"],
        message:
          "Kategori usia resmi tidak boleh diisi saat meminta revisi atau menolak.",
      });
    }
  });

export function isSavedAssessmentComplete(
  evaluation: EvaluationItem | null | undefined,
  indicators: ClassificationIndicatorItem[],
): boolean {
  if (!evaluation || !Array.isArray(evaluation.details)) {
    return false;
  }

  const activeIds = indicators
    .filter((item) => item.is_active)
    .map((item) => item.id);

  if (activeIds.length === 0) {
    return false;
  }

  const validByIndicator = new Map<number, EvaluationDetailItem>();
  for (const detail of evaluation.details) {
    if (detail.is_present && detail.severity === "none") {
      continue;
    }
    validByIndicator.set(detail.indicator_id, detail);
  }

  return activeIds.every((id) => validByIndicator.has(id));
}

export function formatConfidencePercent(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "-";
  }
  const clamped = Math.min(1, Math.max(0, value));
  return `${Math.round(clamped * 100)}%`;
}

export function parseAiFindings(raw: unknown): AiFindingItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const allowedSeverities = new Set<ContentSeverity>([
    "none",
    "mild",
    "moderate",
    "strong",
  ]);
  const parsed: AiFindingItem[] = [];

  for (const item of raw) {
    if (typeof item !== "object" || item === null) {
      continue;
    }
    const record = item as Record<string, unknown>;
    const indicatorCode =
      typeof record.indicator_code === "string"
        ? record.indicator_code
        : "";
    if (!indicatorCode) {
      continue;
    }

    const severityCandidate =
      typeof record.severity === "string" ? record.severity : "none";
    const severity = allowedSeverities.has(severityCandidate as ContentSeverity)
      ? (severityCandidate as ContentSeverity)
      : "none";

    const confidence =
      typeof record.confidence_score === "number" &&
      Number.isFinite(record.confidence_score)
        ? Math.min(1, Math.max(0, record.confidence_score))
        : 0;

    const evidenceAssetIds = Array.isArray(record.evidence_asset_ids)
      ? record.evidence_asset_ids.filter(
          (id): id is number => typeof id === "number" && Number.isInteger(id) && id > 0,
        )
      : [];

    parsed.push({
      indicator_code: indicatorCode,
      detected: Boolean(record.detected),
      severity,
      confidence_score: confidence,
      evidence_asset_ids: evidenceAssetIds,
      notes: typeof record.notes === "string" ? record.notes : "",
    });
  }

  return parsed;
}

export function getAgeCategoryBadgeMeta(code: string): {
  label: string;
  badgeClass: string;
} {
  switch (code) {
    case "SU":
    case "3+":
      return {
        label: code,
        badgeClass:
          "border-state-success/30 bg-state-success-bg text-state-success",
      };
    case "7+":
      return {
        label: code,
        badgeClass: "border-state-info/30 bg-state-info-bg text-state-info",
      };
    case "13+":
    case "15+":
      return {
        label: code,
        badgeClass:
          "border-state-warning/30 bg-state-warning-bg text-state-warning",
      };
    case "18+":
    default:
      return {
        label: code,
        badgeClass:
          "border-state-danger/30 bg-state-danger-bg text-state-danger",
      };
  }
}

export function extractFirstFieldError(
  fieldErrors: Record<string, string[]>,
): string | null {
  for (const list of Object.values(fieldErrors)) {
    if (Array.isArray(list) && typeof list[0] === "string" && list[0].trim()) {
      return list[0];
    }
  }
  return null;
}
