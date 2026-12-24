import { z } from "zod";
import {
  sanitizeCommunityRatingItem,
  type ContentSeverityLevel,
  type PublicCommunityRatingItem,
} from "@/lib/validators/public-catalog";

export const CONTENT_FEEDBACK_TYPES = [
  "missing_indicator",
  "understated_severity",
  "overstated_severity",
  "age_category_mismatch",
  "other",
] as const;

export const CONTENT_SEVERITY_LEVELS = [
  "none",
  "mild",
  "moderate",
  "strong",
] as const;

export const CONTENT_FEEDBACK_STATUSES = [
  "pending",
  "reviewed",
  "actioned",
  "dismissed",
] as const;

export const EVALUATOR_FEEDBACK_TRANSITION_STATUSES = [
  "reviewed",
  "actioned",
  "dismissed",
] as const;

export const COMMUNITY_REPORT_TARGET_TYPES = [
  "game",
  "community_rating",
] as const;

export const COMMUNITY_REPORT_REASONS = [
  "spam",
  "harassment",
  "hate_speech",
  "misleading_info",
  "inappropriate_content",
  "other",
] as const;

export const COMMUNITY_REPORT_STATUSES = [
  "open",
  "in_review",
  "resolved",
  "dismissed",
] as const;

export const ADMIN_REPORT_TRANSITION_STATUSES = [
  "in_review",
  "resolved",
  "dismissed",
] as const;

export const COMMUNITY_REPORT_ACTIONS = [
  "none",
  "warning_issued",
  "review_removed",
] as const;

export const PLAYER_ACTIVITY_TABS = [
  "overview",
  "ratings",
  "feedbacks",
  "reports",
] as const;

export type ContentFeedbackType = (typeof CONTENT_FEEDBACK_TYPES)[number];
export type ContentFeedbackStatus = (typeof CONTENT_FEEDBACK_STATUSES)[number];
export type CommunityReportTargetType =
  (typeof COMMUNITY_REPORT_TARGET_TYPES)[number];
export type CommunityReportReasonCategory =
  (typeof COMMUNITY_REPORT_REASONS)[number];
export type CommunityReportStatus = (typeof COMMUNITY_REPORT_STATUSES)[number];
export type CommunityReportActionTaken =
  (typeof COMMUNITY_REPORT_ACTIONS)[number];
export type PlayerActivityTab = (typeof PLAYER_ACTIVITY_TABS)[number];

export const CONTENT_FEEDBACK_TYPE_LABELS: Record<ContentFeedbackType, string> = {
  missing_indicator: "Indikator Konten Hilang / Belum Tercantum",
  understated_severity: "Tingkat Keparahan Terlalu Rendah",
  overstated_severity: "Tingkat Keparahan Terlalu Tinggi",
  age_category_mismatch: "Klasifikasi Usia Tidak Sesuai",
  other: "Lainnya",
};

export const CONTENT_FEEDBACK_STATUS_LABELS: Record<
  ContentFeedbackStatus,
  string
> = {
  pending: "Menunggu Tinjauan",
  reviewed: "Sedang Ditinjau",
  actioned: "Ditindaklanjuti",
  dismissed: "Ditolak / Ditutup",
};

export const SUGGESTED_SEVERITY_LABELS: Record<ContentSeverityLevel, string> = {
  none: "Tidak Ada",
  mild: "Ringan",
  moderate: "Sedang",
  strong: "Kuat",
};

export const COMMUNITY_REPORT_TARGET_LABELS: Record<
  CommunityReportTargetType,
  string
> = {
  game: "Halaman Game",
  community_rating: "Ulasan Pengguna",
};

export const COMMUNITY_REPORT_REASON_LABELS: Record<
  CommunityReportReasonCategory,
  string
> = {
  spam: "Spam atau Promosi Berulang",
  harassment: "Pelecehan atau Perundungan",
  hate_speech: "Ujaran Kebencian",
  misleading_info: "Informasi Menyesatkan",
  inappropriate_content: "Konten Tidak Pantas",
  other: "Lainnya",
};

export const COMMUNITY_REPORT_STATUS_LABELS: Record<
  CommunityReportStatus,
  string
> = {
  open: "Terbuka",
  in_review: "Sedang Ditinjau",
  resolved: "Selesai",
  dismissed: "Ditolak",
};

export const COMMUNITY_REPORT_ACTION_LABELS: Record<
  CommunityReportActionTaken,
  string
> = {
  none: "Tanpa Tindakan Lanjutan",
  warning_issued: "Peringatan Diterbitkan",
  review_removed: "Ulasan Dihapus Moderator",
};

export interface CommunityActorSummary {
  id: number;
  full_name: string;
  username: string;
}

export interface CommunityGameBrief {
  id: number;
  title: string;
  slug: string;
  release_status: "unreleased" | "released";
}

export interface FeedbackContextIndicator {
  id: number;
  code: string;
  name: string;
  description: string;
}

export interface FeedbackContextData {
  game: {
    id: number;
    title: string;
    slug: string;
  };
  can_submit_feedback: boolean;
  feedback_conflict_code: string | null;
  feedback_conflict_reason: string | null;
  can_submit_report: boolean;
  report_conflict_code: string | null;
  report_conflict_reason: string | null;
  indicators: FeedbackContextIndicator[];
  recent_reviews: PublicCommunityRatingItem[];
}

export interface ContentFeedbackItem {
  id: number;
  feedback_type: ContentFeedbackType;
  suggested_severity: ContentSeverityLevel | null;
  description: string;
  evidence_note: string | null;
  status: ContentFeedbackStatus;
  resolution_notes: string | null;
  reviewed_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  game: CommunityGameBrief | null;
  game_version: {
    id: number;
    version_number: string;
  } | null;
  indicator: {
    id: number;
    code: string;
    name: string;
    description: string;
  } | null;
  reporter: CommunityActorSummary | null;
  reviewer: CommunityActorSummary | null;
}

export interface CommunityReportItem {
  id: number;
  target_type: CommunityReportTargetType;
  target_id: number;
  reason_category: CommunityReportReasonCategory;
  description: string;
  status: CommunityReportStatus;
  action_taken: string | null;
  resolution_notes: string | null;
  resolved_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  game: CommunityGameBrief | null;
  reporter: CommunityActorSummary | null;
  resolver: CommunityActorSummary | null;
  reported_rating: PublicCommunityRatingItem | null;
}

export interface PlayerActivityRatingItem {
  id: number;
  gameplay_rating: number;
  visuals_rating: number;
  audio_rating: number;
  story_rating: number;
  value_rating: number;
  overall_rating: number;
  review_title: string | null;
  review_body: string | null;
  created_at: string | null;
  updated_at: string | null;
  game: CommunityGameBrief | null;
}

export interface PaginationMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export interface PlayerActivityData {
  tab: PlayerActivityTab;
  summary: {
    ratings_count: number;
    feedbacks_count: number;
    reports_count: number;
  };
  ratings: PlayerActivityRatingItem[];
  feedbacks: ContentFeedbackItem[];
  reports: CommunityReportItem[];
  meta: PaginationMeta | null;
}

export interface EvaluatorContentFeedbacksResponse {
  data: ContentFeedbackItem[];
  meta: PaginationMeta;
}

export interface AdminReportsResponse {
  data: CommunityReportItem[];
  counts: {
    open: number;
    in_review: number;
    resolved: number;
    dismissed: number;
  };
  meta: PaginationMeta;
}

function emptyStringToNull(value: unknown): unknown {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
  }
  return value;
}

function normalizePositiveInt(value: unknown): number | null {
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 1) {
    return value;
  }
  return null;
}

function safeFiniteScore(value: unknown): number {
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? num : 0;
}

export function parsePositiveIntId(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || String(parsed) !== trimmed) {
    return null;
  }
  return parsed;
}

export function sanitizeRatingIdParam(
  raw: string | string[] | undefined,
): number | null {
  const candidate = Array.isArray(raw) ? raw[0] : raw;
  if (!candidate) {
    return null;
  }
  return parsePositiveIntId(candidate);
}

export const storeContentFeedbackSchema = z.object({
  feedback_type: z.enum(CONTENT_FEEDBACK_TYPES, {
    message: "Jenis masukan konten tidak valid.",
  }),
  indicator_id: z
    .number()
    .int("ID indikator harus bilangan bulat.")
    .positive("ID indikator tidak valid.")
    .nullable()
    .optional(),
  suggested_severity: z.preprocess(
    emptyStringToNull,
    z
      .enum(CONTENT_SEVERITY_LEVELS, {
        message: "Tingkat keparahan usulan tidak valid.",
      })
      .nullable()
      .optional(),
  ),
  description: z
    .string({ message: "Deskripsi masukan wajib diisi." })
    .trim()
    .min(10, "Deskripsi masukan minimal 10 karakter.")
    .max(2000, "Deskripsi masukan maksimal 2000 karakter."),
  evidence_note: z.preprocess(
    emptyStringToNull,
    z
      .string()
      .trim()
      .max(500, "Catatan bukti maksimal 500 karakter.")
      .nullable()
      .optional(),
  ),
});

export type StoreContentFeedbackPayload = z.infer<
  typeof storeContentFeedbackSchema
>;

export const storeCommunityReportSchema = z
  .object({
    target_type: z.enum(COMMUNITY_REPORT_TARGET_TYPES, {
      message: "Tipe target laporan tidak valid.",
    }),
    target_id: z
      .number()
      .int("ID target laporan harus bilangan bulat.")
      .positive("ID target laporan tidak valid.")
      .nullable()
      .optional(),
    reason_category: z.enum(COMMUNITY_REPORT_REASONS, {
      message: "Kategori alasan laporan tidak valid.",
    }),
    description: z
      .string({ message: "Deskripsi laporan wajib diisi." })
      .trim()
      .min(10, "Deskripsi laporan minimal 10 karakter.")
      .max(2000, "Deskripsi laporan maksimal 2000 karakter."),
  })
  .superRefine((data, ctx) => {
    if (
      data.target_type === "community_rating" &&
      (!data.target_id || data.target_id < 1)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["target_id"],
        message: "Pilih ulasan komunitas yang ingin dilaporkan.",
      });
    }
  });

export type StoreCommunityReportPayload = z.infer<
  typeof storeCommunityReportSchema
>;

export const updateContentFeedbackStatusSchema = z
  .object({
    status: z.enum(EVALUATOR_FEEDBACK_TRANSITION_STATUSES, {
      message: "Status tindak lanjut evaluator tidak valid.",
    }),
    resolution_notes: z.preprocess(
      emptyStringToNull,
      z
        .string()
        .trim()
        .max(2000, "Catatan resolusi maksimal 2000 karakter.")
        .nullable()
        .optional(),
    ),
  })
  .superRefine((data, ctx) => {
    const notes = data.resolution_notes ?? null;
    if (
      (data.status === "actioned" || data.status === "dismissed") &&
      (!notes || notes.length < 5)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["resolution_notes"],
        message:
          "Catatan resolusi minimal 5 karakter wajib diisi saat menindaklanjuti atau menolak masukan.",
      });
    }
    if (data.status === "reviewed" && notes !== null && notes.length < 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["resolution_notes"],
        message: "Catatan peninjauan minimal 3 karakter jika diisi.",
      });
    }
  });

export type UpdateContentFeedbackStatusPayload = z.infer<
  typeof updateContentFeedbackStatusSchema
>;

export const resolveCommunityReportSchema = z
  .object({
    status: z.enum(ADMIN_REPORT_TRANSITION_STATUSES, {
      message: "Status moderasi laporan tidak valid.",
    }),
    resolution_notes: z.preprocess(
      emptyStringToNull,
      z
        .string()
        .trim()
        .max(2000, "Catatan resolusi maksimal 2000 karakter.")
        .nullable()
        .optional(),
    ),
    remove_reported_review: z.boolean().optional(),
    action_taken: z.preprocess(
      emptyStringToNull,
      z
        .enum(COMMUNITY_REPORT_ACTIONS, {
          message: "Tindakan moderasi tidak valid.",
        })
        .nullable()
        .optional(),
    ),
  })
  .superRefine((data, ctx) => {
    const notes = data.resolution_notes ?? null;
    if (
      (data.status === "resolved" || data.status === "dismissed") &&
      (!notes || notes.length < 5)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["resolution_notes"],
        message:
          "Catatan resolusi minimal 5 karakter wajib diisi saat menyelesaikan atau menolak laporan.",
      });
    }
    if (data.status === "in_review" && notes !== null && notes.length < 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["resolution_notes"],
        message: "Catatan peninjauan minimal 3 karakter jika diisi.",
      });
    }

    const actionTaken = data.action_taken ?? null;
    if (data.remove_reported_review === true) {
      if (data.status !== "resolved") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["remove_reported_review"],
          message:
            "Penghapusan ulasan terlapor hanya dapat dilakukan saat status laporan Diselesaikan.",
        });
      }
      if (actionTaken !== null && actionTaken !== "review_removed") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["action_taken"],
          message:
            "Tindakan moderasi harus selaras dengan opsi penghapusan ulasan.",
        });
      }
    }

    if (actionTaken === "review_removed") {
      if (data.status !== "resolved") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["status"],
          message:
            "Penghapusan ulasan hanya diizinkan pada status Diselesaikan.",
        });
      }
      if (data.remove_reported_review !== true) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["remove_reported_review"],
          message:
            "Aktifkan konfirmasi penghapusan ulasan terlapor untuk menyelesaikan penghapusan ulasan.",
        });
      }
    }

    if (actionTaken === "warning_issued" && data.status !== "resolved") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["status"],
        message: "Penerbitan peringatan hanya dapat dilakukan pada status Diselesaikan.",
      });
    }
  });

export type ResolveCommunityReportPayload = z.infer<
  typeof resolveCommunityReportSchema
>;

export const playerActivityQuerySchema = z.object({
  tab: z.enum(PLAYER_ACTIVITY_TABS).default("overview"),
  page: z.coerce.number().int().min(1).default(1),
  per_page: z.coerce.number().int().min(1).max(20).default(10),
});

export const evaluatorContentFeedbacksQuerySchema = z.object({
  status: z.enum(["all", ...CONTENT_FEEDBACK_STATUSES]).default("all"),
  game_id: z.coerce.number().int().positive().optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  per_page: z.coerce.number().int().min(1).max(30).default(15),
});

export const adminReportsQuerySchema = z.object({
  status: z.enum(["all", ...COMMUNITY_REPORT_STATUSES]).default("all"),
  target_type: z.enum(["all", ...COMMUNITY_REPORT_TARGET_TYPES]).default("all"),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  per_page: z.coerce.number().int().min(1).max(30).default(15),
});

function sanitizeActorSummary(raw: unknown): CommunityActorSummary | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const id = normalizePositiveInt(obj.id);
  if (id === null) {
    return null;
  }
  return {
    id,
    full_name: typeof obj.full_name === "string" ? obj.full_name : "Pengguna IGRS",
    username: typeof obj.username === "string" ? obj.username : "user",
  };
}

function sanitizeGameBrief(raw: unknown): CommunityGameBrief | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const id = normalizePositiveInt(obj.id);
  if (id === null) {
    return null;
  }
  return {
    id,
    title: typeof obj.title === "string" ? obj.title : "Game IGRS",
    slug: typeof obj.slug === "string" ? obj.slug : "",
    release_status:
      obj.release_status === "unreleased" ? "unreleased" : "released",
  };
}

function sanitizeRatingWithUserFallback(
  raw: unknown,
): PublicCommunityRatingItem | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const normalized = obj.reviewer
    ? obj
    : obj.user
      ? { ...obj, reviewer: obj.user }
      : obj;
  return sanitizeCommunityRatingItem(normalized);
}

function sanitizePaginationMeta(
  raw: unknown,
  fallbackCount: number,
  defaultPerPage = 15,
): PaginationMeta {
  const obj =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const current = normalizePositiveInt(obj.current_page) ?? 1;
  const last = normalizePositiveInt(obj.last_page) ?? 1;
  const perPage = normalizePositiveInt(obj.per_page) ?? defaultPerPage;
  const total =
    typeof obj.total === "number" && Number.isFinite(obj.total) && obj.total >= 0
      ? obj.total
      : fallbackCount;
  return {
    current_page: current,
    last_page: last,
    per_page: perPage,
    total,
  };
}

export function sanitizeContentFeedbackItem(
  raw: unknown,
): ContentFeedbackItem | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const id = normalizePositiveInt(obj.id);
  if (id === null) {
    return null;
  }

  const rawType = obj.feedback_type as ContentFeedbackType;
  const feedbackType = CONTENT_FEEDBACK_TYPES.includes(rawType)
    ? rawType
    : "other";
  const rawSeverity = obj.suggested_severity as ContentSeverityLevel;
  const suggestedSeverity = CONTENT_SEVERITY_LEVELS.includes(rawSeverity)
    ? rawSeverity
    : null;
  const rawStatus = obj.status as ContentFeedbackStatus;
  const status = CONTENT_FEEDBACK_STATUSES.includes(rawStatus)
    ? rawStatus
    : "pending";

  const gvObj =
    obj.game_version && typeof obj.game_version === "object"
      ? (obj.game_version as Record<string, unknown>)
      : null;
  const gvId = gvObj ? normalizePositiveInt(gvObj.id) : null;

  const indObj =
    obj.indicator && typeof obj.indicator === "object"
      ? (obj.indicator as Record<string, unknown>)
      : null;
  const indId = indObj ? normalizePositiveInt(indObj.id) : null;

  return {
    id,
    feedback_type: feedbackType,
    suggested_severity: suggestedSeverity,
    description: typeof obj.description === "string" ? obj.description : "",
    evidence_note:
      typeof obj.evidence_note === "string" ? obj.evidence_note : null,
    status,
    resolution_notes:
      typeof obj.resolution_notes === "string" ? obj.resolution_notes : null,
    reviewed_at: typeof obj.reviewed_at === "string" ? obj.reviewed_at : null,
    created_at: typeof obj.created_at === "string" ? obj.created_at : null,
    updated_at: typeof obj.updated_at === "string" ? obj.updated_at : null,
    game: sanitizeGameBrief(obj.game),
    game_version:
      gvId !== null && gvObj
        ? {
            id: gvId,
            version_number:
              typeof gvObj.version_number === "string"
                ? gvObj.version_number
                : "1.0.0",
          }
        : null,
    indicator:
      indId !== null && indObj
        ? {
            id: indId,
            code: typeof indObj.code === "string" ? indObj.code : "",
            name: typeof indObj.name === "string" ? indObj.name : "",
            description:
              typeof indObj.description === "string" ? indObj.description : "",
          }
        : null,
    reporter: sanitizeActorSummary(obj.reporter),
    reviewer: sanitizeActorSummary(obj.reviewer),
  };
}

export function sanitizeCommunityReportItem(
  raw: unknown,
): CommunityReportItem | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const id = normalizePositiveInt(obj.id);
  if (id === null) {
    return null;
  }

  const targetType: CommunityReportTargetType =
    obj.target_type === "community_rating" ? "community_rating" : "game";
  const rawReason = obj.reason_category as CommunityReportReasonCategory;
  const reasonCategory = COMMUNITY_REPORT_REASONS.includes(rawReason)
    ? rawReason
    : "other";
  const rawStatus = obj.status as CommunityReportStatus;
  const status = COMMUNITY_REPORT_STATUSES.includes(rawStatus)
    ? rawStatus
    : "open";

  return {
    id,
    target_type: targetType,
    target_id: normalizePositiveInt(obj.target_id) ?? 0,
    reason_category: reasonCategory,
    description: typeof obj.description === "string" ? obj.description : "",
    status,
    action_taken:
      typeof obj.action_taken === "string" ? obj.action_taken : null,
    resolution_notes:
      typeof obj.resolution_notes === "string" ? obj.resolution_notes : null,
    resolved_at: typeof obj.resolved_at === "string" ? obj.resolved_at : null,
    created_at: typeof obj.created_at === "string" ? obj.created_at : null,
    updated_at: typeof obj.updated_at === "string" ? obj.updated_at : null,
    game: sanitizeGameBrief(obj.game),
    reporter: sanitizeActorSummary(obj.reporter),
    resolver: sanitizeActorSummary(obj.resolver),
    reported_rating: sanitizeRatingWithUserFallback(obj.reported_rating),
  };
}

function sanitizePlayerActivityRatingItem(
  raw: unknown,
): PlayerActivityRatingItem | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const id = normalizePositiveInt(obj.id);
  if (id === null) {
    return null;
  }

  return {
    id,
    gameplay_rating: safeFiniteScore(obj.gameplay_rating),
    visuals_rating: safeFiniteScore(obj.visuals_rating),
    audio_rating: safeFiniteScore(obj.audio_rating),
    story_rating: safeFiniteScore(obj.story_rating),
    value_rating: safeFiniteScore(obj.value_rating),
    overall_rating: safeFiniteScore(obj.overall_rating),
    review_title: typeof obj.review_title === "string" ? obj.review_title : null,
    review_body: typeof obj.review_body === "string" ? obj.review_body : null,
    created_at: typeof obj.created_at === "string" ? obj.created_at : null,
    updated_at: typeof obj.updated_at === "string" ? obj.updated_at : null,
    game: sanitizeGameBrief(obj.game),
  };
}

export function sanitizeFeedbackContextPayload(
  raw: unknown,
): FeedbackContextData {
  const obj =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const gameObj =
    obj.game && typeof obj.game === "object"
      ? (obj.game as Record<string, unknown>)
      : {};
  const indicatorsRaw = Array.isArray(obj.indicators) ? obj.indicators : [];
  const reviewsRaw = Array.isArray(obj.recent_reviews)
    ? obj.recent_reviews
    : [];

  return {
    game: {
      id: normalizePositiveInt(gameObj.id) ?? 0,
      title: typeof gameObj.title === "string" ? gameObj.title : "Game IGRS",
      slug: typeof gameObj.slug === "string" ? gameObj.slug : "",
    },
    can_submit_feedback: Boolean(obj.can_submit_feedback),
    feedback_conflict_code:
      typeof obj.feedback_conflict_code === "string"
        ? obj.feedback_conflict_code
        : null,
    feedback_conflict_reason:
      typeof obj.feedback_conflict_reason === "string"
        ? obj.feedback_conflict_reason
        : null,
    can_submit_report: Boolean(obj.can_submit_report),
    report_conflict_code:
      typeof obj.report_conflict_code === "string"
        ? obj.report_conflict_code
        : null,
    report_conflict_reason:
      typeof obj.report_conflict_reason === "string"
        ? obj.report_conflict_reason
        : null,
    indicators: indicatorsRaw
      .map((item) => {
        if (!item || typeof item !== "object") return null;
        const ind = item as Record<string, unknown>;
        const id = normalizePositiveInt(ind.id);
        if (id === null) return null;
        return {
          id,
          code: typeof ind.code === "string" ? ind.code : "",
          name: typeof ind.name === "string" ? ind.name : "",
          description: typeof ind.description === "string" ? ind.description : "",
        };
      })
      .filter((x): x is FeedbackContextIndicator => x !== null),
    recent_reviews: reviewsRaw
      .map((item) => sanitizeRatingWithUserFallback(item))
      .filter((x): x is PublicCommunityRatingItem => x !== null),
  };
}

export function sanitizePlayerActivityPayload(raw: unknown): PlayerActivityData {
  const obj =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const rawTab = obj.tab as PlayerActivityTab;
  const tab = PLAYER_ACTIVITY_TABS.includes(rawTab) ? rawTab : "overview";
  const summaryObj =
    obj.summary && typeof obj.summary === "object"
      ? (obj.summary as Record<string, unknown>)
      : {};
  const ratingsRaw = Array.isArray(obj.ratings) ? obj.ratings : [];
  const feedbacksRaw = Array.isArray(obj.feedbacks) ? obj.feedbacks : [];
  const reportsRaw = Array.isArray(obj.reports) ? obj.reports : [];

  return {
    tab,
    summary: {
      ratings_count: Number(summaryObj.ratings_count) || 0,
      feedbacks_count: Number(summaryObj.feedbacks_count) || 0,
      reports_count: Number(summaryObj.reports_count) || 0,
    },
    ratings: ratingsRaw
      .map(sanitizePlayerActivityRatingItem)
      .filter((x): x is PlayerActivityRatingItem => x !== null),
    feedbacks: feedbacksRaw
      .map(sanitizeContentFeedbackItem)
      .filter((x): x is ContentFeedbackItem => x !== null),
    reports: reportsRaw
      .map(sanitizeCommunityReportItem)
      .filter((x): x is CommunityReportItem => x !== null),
    meta:
      obj.meta && typeof obj.meta === "object"
        ? sanitizePaginationMeta(obj.meta, 0, 10)
        : null,
  };
}

export function sanitizeEvaluatorFeedbacksPayload(
  raw: unknown,
): EvaluatorContentFeedbacksResponse {
  const obj =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const items = Array.isArray(obj.data)
    ? obj.data
        .map(sanitizeContentFeedbackItem)
        .filter((x): x is ContentFeedbackItem => x !== null)
    : [];
  return {
    data: items,
    meta: sanitizePaginationMeta(obj.meta, items.length, 15),
  };
}

export function sanitizeAdminReportsPayload(
  raw: unknown,
): AdminReportsResponse {
  const obj =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const items = Array.isArray(obj.data)
    ? obj.data
        .map(sanitizeCommunityReportItem)
        .filter((x): x is CommunityReportItem => x !== null)
    : [];
  const countsObj =
    obj.counts && typeof obj.counts === "object"
      ? (obj.counts as Record<string, unknown>)
      : {};
  return {
    data: items,
    counts: {
      open: Number(countsObj.open) || 0,
      in_review: Number(countsObj.in_review) || 0,
      resolved: Number(countsObj.resolved) || 0,
      dismissed: Number(countsObj.dismissed) || 0,
    },
    meta: sanitizePaginationMeta(obj.meta, items.length, 15),
  };
}

export function translateCommunityFeedbackError(
  code?: string,
  fallbackMessage?: string,
): string {
  switch (code) {
    case "PLAYER_ROLE_REQUIRED":
      return "Hanya pengguna dengan peran Player yang diizinkan mengirimkan masukan atau laporan ini.";
    case "INSUFFICIENT_ROLE":
    case "FORBIDDEN":
      return "Anda tidak memiliki izin peran yang diperlukan untuk memproses tindakan ini.";
    case "COI_SELF_FEEDBACK_FORBIDDEN":
    case "COI_OWN_GAME_FEEDBACK_FORBIDDEN":
      return "Pemilik studio atau pengelola game sendiri tidak diizinkan mengirim masukan konten untuk game miliknya.";
    case "COI_OWN_GAME_REPORT_FORBIDDEN":
      return "Pemilik studio atau pengelola game sendiri tidak diizinkan melaporkan halaman game miliknya.";
    case "COI_EVALUATOR_CONFLICT_FORBIDDEN":
    case "COI_SELF_REVIEW_FORBIDDEN":
      return "Evaluator tidak diperkenankan meninjau atau menindaklanjuti masukan pada game yang terafiliasi dengan studionya.";
    case "SELF_REPORT_FORBIDDEN":
    case "COI_SELF_REPORT_FORBIDDEN":
      return "Anda tidak dapat melaporkan ulasan milik Anda sendiri.";
    case "COI_SELF_MODERATION_FORBIDDEN":
      return "Anda tidak dapat memoderasi laporan yang berkaitan dengan akun atau konten milik Anda sendiri.";
    case "FEEDBACK_ALREADY_PENDING":
    case "DUPLICATE_PENDING_FEEDBACK":
      return "Anda sudah memiliki masukan konten untuk indikator ini yang masih menunggu peninjauan.";
    case "REPORT_ALREADY_OPEN":
    case "DUPLICATE_OPEN_REPORT":
      return "Anda sudah memiliki laporan aktif untuk target ini. Mohon tunggu proses moderasi selesai.";
    case "REPORTED_TARGET_NOT_FOUND":
    case "INVALID_REPORT_TARGET":
      return "Target ulasan yang dilaporkan tidak ditemukan atau sudah tidak tersedia.";
    case "FEEDBACK_ALREADY_CLOSED":
    case "CONTENT_FEEDBACK_ALREADY_FINALIZED":
      return "Masukan konten ini sudah selesai diproses sehingga statusnya tidak dapat diubah lagi.";
    case "REPORT_ALREADY_CLOSED":
    case "COMMUNITY_REPORT_ALREADY_FINALIZED":
      return "Laporan komunitas ini sudah diselesaikan atau ditolak secara permanen.";
    case "INVALID_STATUS_TRANSITION":
    case "INVALID_FEEDBACK_TRANSITION":
    case "INVALID_REPORT_TRANSITION":
      return "Transisi status tidak diizinkan dari kondisi saat ini.";
    case "RATE_LIMITED":
      return "Permintaan Anda terlalu cepat. Silakan tunggu sebentar sebelum mengirim kembali.";
    default:
      return (
        fallbackMessage?.trim() ||
        "Permintaan tidak dapat diproses saat ini. Silakan periksa kembali isian Anda."
      );
  }
}
