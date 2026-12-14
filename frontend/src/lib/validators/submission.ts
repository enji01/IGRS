import { z } from "zod";
import type { ClassificationCategoryItem } from "@/lib/validators/evaluator";

export type GameMode = "single_player" | "multiplayer" | "both";

export type SubmissionStatus =
  | "draft"
  | "submitted"
  | "validation"
  | "ai_analysis"
  | "waiting_for_review"
  | "ai_unavailable"
  | "under_evaluation"
  | "revision_required"
  | "approved"
  | "rejected";

export type AssetType =
  | "cover"
  | "screenshot"
  | "gameplay_video"
  | "story_video"
  | "trailer"
  | "document"
  | "audio";

export type ContentSeverity = "none" | "mild" | "moderate" | "strong";

export interface GenreItem {
  id: number;
  slug: string;
  name: string;
}

export interface PlatformItem {
  id: number;
  slug: string;
  name: string;
}

export interface ClassificationIndicatorItem {
  id: number;
  code: string;
  name: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
  default_min_age_category: {
    id: number;
    code: string;
    name: string;
    min_age: number;
  } | null;
}

export interface TaxonomiesData {
  genres: GenreItem[];
  platforms: PlatformItem[];
  classification_indicators: ClassificationIndicatorItem[];
}

export interface GameAssetItem {
  id: number;
  submission_id: number;
  asset_type: AssetType;
  visibility: string;
  original_filename: string;
  mime_type: string;
  file_size_bytes: number;
  sort_order: number;
  stream_url: string;
  created_at?: string | null;
}

export interface DeclarationDetailItem {
  id: number;
  indicator_id: number;
  is_present: boolean;
  severity: ContentSeverity;
  developer_notes: string | null;
  indicator?: ClassificationIndicatorItem | null;
}

export interface ContentDeclarationItem {
  id: number;
  submission_id: number;
  declared_by: number;
  additional_notes: string | null;
  confirmed_accurate: boolean;
  declared_at: string | null;
  details?: DeclarationDetailItem[];
}

export interface SubmissionDetail {
  id: number;
  game_version_id: number;
  parent_submission_id: number | null;
  submitted_by: number;
  attempt_number: number;
  status: SubmissionStatus;
  submitted_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  game_version?: {
    id: number;
    game_id: number;
    version_number: string;
    update_type: string;
    changelog: string | null;
    is_published_version: boolean;
    published_at: string | null;
    game?: {
      id: number;
      developer_profile_id: number;
      title: string;
      slug: string;
      description: string;
      publisher_name: string | null;
      game_mode: GameMode;
      primary_language: string;
      release_status: string;
      release_date: string | null;
      official_age_category?: ClassificationCategoryItem | null;
      genres?: GenreItem[];
      platforms?: PlatformItem[];
    };
  };
  assets?: GameAssetItem[];
  content_declaration?: ContentDeclarationItem | null;
}

export interface DeveloperDecisionActor {
  id: number;
  full_name: string;
  username: string;
}

export interface DeveloperVersionDecision {
  id: number;
  decision: "approved" | "revision_required" | "rejected" | string;
  decision_reason: string;
  ai_agreed: boolean | null;
  decided_at: string | null;
  age_category: ClassificationCategoryItem | null;
  decider: DeveloperDecisionActor | null;
}

export interface DeveloperVersionSubmission {
  id: number;
  game_version_id: number;
  parent_submission_id: number | null;
  attempt_number: number;
  status: SubmissionStatus;
  assets_count: number;
  submitted_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  ai_result?: {
    id: number;
    status: string;
    recommended_age_code: string | null;
    overall_confidence: number | null;
  } | null;
  assigned_evaluator?: DeveloperDecisionActor | null;
  rating_decisions?: DeveloperVersionDecision[];
}

export interface DeveloperVersionSummary {
  id: number;
  game_id: number;
  version_number: string;
  update_type: string;
  changelog: string | null;
  is_published_version: boolean;
  published_at: string | null;
  created_at: string | null;
  submissions: DeveloperVersionSubmission[];
}

export interface DeveloperGameDetail {
  id: number;
  developer_profile_id: number;
  title: string;
  slug: string;
  description: string;
  publisher_name: string | null;
  game_mode: string;
  primary_language: string;
  release_status: string;
  release_date: string | null;
  official_age_category: ClassificationCategoryItem | null;
  genres: GenreItem[];
  platforms: PlatformItem[];
  versions: DeveloperVersionSummary[];
  created_at: string | null;
  updated_at: string | null;
}

export interface DeveloperGameSummary {
  id: number;
  developer_profile_id: number;
  title: string;
  slug: string;
  description: string;
  publisher_name: string | null;
  game_mode: GameMode;
  primary_language: string;
  release_status: string;
  release_date: string | null;
  official_age_category?: ClassificationCategoryItem | null;
  genres?: GenreItem[];
  platforms?: PlatformItem[];
  latest_submission: {
    id: number;
    game_version_id: number;
    version_number: string;
    attempt_number: number;
    status: SubmissionStatus;
    assets_count: number;
    submitted_at: string | null;
    created_at: string | null;
    updated_at: string | null;
  } | null;
}

export interface DeveloperGamesResponse {
  data: DeveloperGameSummary[];
  links?: {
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

export const INLINE_STREAM_MIME_ALLOWLIST = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "video/mp4",
  "video/webm",
  "audio/mpeg",
  "audio/ogg",
  "application/ogg",
  "audio/wav",
  "audio/x-wav",
]);

export interface AssetRule {
  label: string;
  maxCount: number;
  maxBytes: number;
  maxLabel: string;
  accept: string;
  hint: string;
  allowedMimes: string[];
  allowedExtensions: string[];
}

export const ASSET_RULES: Record<AssetType, AssetRule> = {
  cover: {
    label: "Cover Utama",
    maxCount: 1,
    maxBytes: 5 * 1024 * 1024,
    maxLabel: "5 MB",
    accept: "image/jpeg,image/png,image/webp",
    hint: "JPEG, PNG, atau WEBP (maks. 5 MB, tanpa SVG)",
    allowedMimes: ["image/jpeg", "image/png", "image/webp"],
    allowedExtensions: ["jpg", "jpeg", "png", "webp"],
  },
  screenshot: {
    label: "Screenshot Gameplay",
    maxCount: 10,
    maxBytes: 5 * 1024 * 1024,
    maxLabel: "5 MB",
    accept: "image/jpeg,image/png,image/webp",
    hint: "JPEG, PNG, atau WEBP (maks. 5 MB per gambar, maks. 10)",
    allowedMimes: ["image/jpeg", "image/png", "image/webp"],
    allowedExtensions: ["jpg", "jpeg", "png", "webp"],
  },
  gameplay_video: {
    label: "Video Gameplay",
    maxCount: 2,
    maxBytes: 50 * 1024 * 1024,
    maxLabel: "50 MB",
    accept: "video/mp4,video/webm",
    hint: "MP4 atau WEBM (maks. 50 MB, maks. 2)",
    allowedMimes: ["video/mp4", "video/webm"],
    allowedExtensions: ["mp4", "webm"],
  },
  story_video: {
    label: "Video Cerita / Cutscene",
    maxCount: 2,
    maxBytes: 50 * 1024 * 1024,
    maxLabel: "50 MB",
    accept: "video/mp4,video/webm",
    hint: "MP4 atau WEBM (maks. 50 MB, maks. 2)",
    allowedMimes: ["video/mp4", "video/webm"],
    allowedExtensions: ["mp4", "webm"],
  },
  trailer: {
    label: "Trailer Game",
    maxCount: 2,
    maxBytes: 50 * 1024 * 1024,
    maxLabel: "50 MB",
    accept: "video/mp4,video/webm",
    hint: "MP4 atau WEBM (maks. 50 MB, maks. 2)",
    allowedMimes: ["video/mp4", "video/webm"],
    allowedExtensions: ["mp4", "webm"],
  },
  document: {
    label: "Dokumen Pendukung (GDD / Skrip)",
    maxCount: 3,
    maxBytes: 10 * 1024 * 1024,
    maxLabel: "10 MB",
    accept: "application/pdf",
    hint: "PDF (maks. 10 MB, maks. 3)",
    allowedMimes: ["application/pdf"],
    allowedExtensions: ["pdf"],
  },
  audio: {
    label: "Sampel Audio / Dialog",
    maxCount: 3,
    maxBytes: 15 * 1024 * 1024,
    maxLabel: "15 MB",
    accept: "audio/mpeg,audio/ogg,audio/wav,.mp3,.ogg,.wav",
    hint: "MP3, OGG, atau WAV (maks. 15 MB, maks. 3)",
    allowedMimes: [
      "audio/mpeg",
      "audio/mp3",
      "audio/ogg",
      "application/ogg",
      "audio/wav",
      "audio/x-wav",
      "audio/wave",
    ],
    allowedExtensions: ["mp3", "ogg", "wav"],
  },
};

export const SUBMISSION_STATUS_VALUES: SubmissionStatus[] = [
  "draft",
  "submitted",
  "validation",
  "ai_analysis",
  "waiting_for_review",
  "ai_unavailable",
  "under_evaluation",
  "revision_required",
  "approved",
  "rejected",
];

const VERSION_NUMBER_REGEX = /^v?\d+\.\d+(\.\d+)?$/i;

const nullableTrimmed = (maxLength: number, fieldLabel: string) =>
  z.preprocess(
    (value) => {
      if (typeof value !== "string") {
        return value;
      }
      const trimmed = value.trim();
      return trimmed === "" ? null : trimmed;
    },
    z
      .string()
      .max(maxLength, `${fieldLabel} maksimal ${maxLength} karakter.`)
      .nullable()
      .optional(),
  );

export const createDraftGameSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Judul game minimal 2 karakter.")
    .max(200, "Judul game maksimal 200 karakter."),
  description: z
    .string()
    .trim()
    .min(20, "Deskripsi game minimal 20 karakter.")
    .max(5000, "Deskripsi game maksimal 5000 karakter."),
  publisher_name: nullableTrimmed(150, "Nama penerbit"),
  game_mode: z.enum(["single_player", "multiplayer", "both"], {
    message: "Pilih mode permainan yang valid.",
  }),
  primary_language: z
    .string()
    .trim()
    .min(1, "Bahasa utama wajib diisi.")
    .max(50, "Bahasa utama maksimal 50 karakter."),
  genre_ids: z
    .array(z.number().int().positive())
    .min(1, "Pilih minimal 1 genre game."),
  platform_ids: z
    .array(z.number().int().positive())
    .min(1, "Pilih minimal 1 platform target."),
  version_number: z.preprocess(
    (value) => {
      if (typeof value !== "string") {
        return value;
      }
      const trimmed = value.trim();
      return trimmed === "" ? null : trimmed;
    },
    z
      .string()
      .max(50, "Nomor versi maksimal 50 karakter.")
      .regex(
        VERSION_NUMBER_REGEX,
        "Format versi harus seperti 1.0.0 atau v1.0.",
      )
      .nullable()
      .optional(),
  ),
  changelog: nullableTrimmed(3000, "Catatan rilis"),
});

export const updateDraftSubmissionSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, "Judul game minimal 2 karakter.")
      .max(200, "Judul game maksimal 200 karakter.")
      .optional(),
    description: z
      .string()
      .trim()
      .min(20, "Deskripsi game minimal 20 karakter.")
      .max(5000, "Deskripsi game maksimal 5000 karakter.")
      .optional(),
    publisher_name: nullableTrimmed(150, "Nama penerbit"),
    game_mode: z
      .enum(["single_player", "multiplayer", "both"])
      .optional(),
    primary_language: z
      .string()
      .trim()
      .min(1, "Bahasa utama wajib diisi.")
      .max(50, "Bahasa utama maksimal 50 karakter.")
      .optional(),
    genre_ids: z
      .array(z.number().int().positive())
      .min(1, "Pilih minimal 1 genre game.")
      .optional(),
    platform_ids: z
      .array(z.number().int().positive())
      .min(1, "Pilih minimal 1 platform target.")
      .optional(),
    version_number: z
      .string()
      .trim()
      .min(1, "Nomor versi tidak boleh kosong.")
      .max(50, "Nomor versi maksimal 50 karakter.")
      .regex(
        VERSION_NUMBER_REGEX,
        "Format versi harus seperti 1.0.0 atau v1.0.",
      )
      .optional(),
    changelog: nullableTrimmed(3000, "Catatan rilis"),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Minimal satu kolom perubahan wajib dikirim.",
  });

export const declarationDetailInputSchema = z
  .object({
    indicator_id: z.number().int().positive(),
    is_present: z.boolean(),
    severity: z.enum(["none", "mild", "moderate", "strong"]),
    developer_notes: nullableTrimmed(1000, "Catatan indikator"),
  })
  .transform((item) => ({
    ...item,
    severity: item.is_present ? item.severity : ("none" as const),
  }))
  .refine((item) => !item.is_present || item.severity !== "none", {
    message: "Tingkat keparahan tidak boleh 'none' jika konten dinyatakan ada.",
    path: ["severity"],
  });

export const upsertContentDeclarationSchema = z.object({
  additional_notes: nullableTrimmed(2000, "Catatan tambahan"),
  confirmed_accurate: z.boolean(),
  details: z
    .array(declarationDetailInputSchema)
    .min(1, "Minimal satu indikator konten harus dievaluasi."),
});

export type CreateDraftGameInput = z.infer<typeof createDraftGameSchema>;
export type UpdateDraftSubmissionInput = z.infer<
  typeof updateDraftSubmissionSchema
>;
export type UpsertContentDeclarationInput = z.infer<
  typeof upsertContentDeclarationSchema
>;

export function validateAssetFileInput(
  assetType: AssetType,
  file: File,
): { ok: true } | { ok: false; message: string } {
  const rule = ASSET_RULES[assetType];
  if (!rule) {
    return { ok: false, message: "Tipe aset tidak dikenali." };
  }

  if (file.size <= 0) {
    return { ok: false, message: "Berkas tidak boleh kosong (0 byte)." };
  }

  if (file.size > rule.maxBytes) {
    return {
      ok: false,
      message: `Ukuran ${rule.label} melebihi batas maksimal ${rule.maxLabel}.`,
    };
  }

  const mime = file.type.trim().toLowerCase();
  if (mime === "image/svg+xml" || mime === "text/html") {
    return {
      ok: false,
      message: "Format SVG atau HTML dilarang demi keamanan sistem.",
    };
  }

  const ext = file.name.includes(".")
    ? file.name.split(".").pop()?.trim().toLowerCase() ?? ""
    : "";

  if (ext === "svg" || ext === "html" || ext === "htm") {
    return {
      ok: false,
      message: "Ekstensi SVG atau HTML dilarang demi keamanan sistem.",
    };
  }

  if (ext !== "" && !rule.allowedExtensions.includes(ext)) {
    return {
      ok: false,
      message: `Ekstensi berkas (.${ext}) tidak cocok untuk ${rule.label}. Gunakan ${rule.hint}.`,
    };
  }

  if (mime !== "") {
    if (!rule.allowedMimes.includes(mime)) {
      return {
        ok: false,
        message: `Format berkas (${mime}) tidak didukung untuk ${rule.label}. Gunakan ${rule.hint}.`,
      };
    }
    return { ok: true };
  }

  if (!ext || !rule.allowedExtensions.includes(ext)) {
    return {
      ok: false,
      message: `Ekstensi berkas tidak didukung untuk ${rule.label}. Gunakan ${rule.hint}.`,
    };
  }

  return { ok: true };
}

export function validateCompleteDeclarationForSubmit(
  declaration: {
    confirmed_accurate: boolean;
    details: Array<{ indicator_id: number; is_present: boolean; severity: ContentSeverity }>;
  } | null | undefined,
  activeIndicatorIds: number[],
): string | null {
  if (!declaration || !declaration.confirmed_accurate) {
    return "Deklarasi konten wajib dikonfirmasi akurat sebelum mengirim pengajuan.";
  }

  const coveredIds = new Set(declaration.details.map((d) => d.indicator_id));
  const missing = activeIndicatorIds.filter((id) => !coveredIds.has(id));
  if (missing.length > 0) {
    return "Semua indikator klasifikasi aktif wajib dinilai sebelum mengirim pengajuan.";
  }

  return null;
}

export function rewriteAssetStreamUrl(asset: GameAssetItem): GameAssetItem {
  return {
    ...asset,
    stream_url: `/api/assets/${asset.id}`,
  };
}

export function rewriteSubmissionAssetUrls<T extends { assets?: GameAssetItem[] }>(
  submission: T,
): T {
  if (!Array.isArray(submission.assets)) {
    return submission;
  }

  return {
    ...submission,
    assets: submission.assets.map(rewriteAssetStreamUrl),
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getSubmissionStatusMeta(status: SubmissionStatus): {
  label: string;
  badgeClass: string;
} {
  switch (status) {
    case "draft":
      return {
        label: "Draft",
        badgeClass: "border-border-default bg-subtle text-ink-secondary",
      };
    case "submitted":
    case "validation":
    case "ai_analysis":
      return {
        label:
          status === "submitted"
            ? "Dikirim"
            : status === "validation"
              ? "Validasi"
              : "Analisis AI",
        badgeClass: "border-state-info/30 bg-state-info-bg text-state-info",
      };
    case "waiting_for_review":
    case "under_evaluation":
      return {
        label:
          status === "waiting_for_review"
            ? "Menunggu Evaluator"
            : "Sedang Dievaluasi",
        badgeClass: "border-state-info/30 bg-state-info-bg text-state-info",
      };
    case "ai_unavailable":
    case "revision_required":
      return {
        label:
          status === "ai_unavailable"
            ? "Antrean Manual"
            : "Perlu Revisi",
        badgeClass:
          "border-state-warning/30 bg-state-warning-bg text-state-warning",
      };
    case "approved":
      return {
        label: "Disetujui / Terklasifikasi",
        badgeClass:
          "border-state-success/30 bg-state-success-bg text-state-success",
      };
    case "rejected":
      return {
        label: "Ditolak",
        badgeClass:
          "border-state-danger/30 bg-state-danger-bg text-state-danger",
      };
  }
}

export const createGameVersionSchema = z.object({
  version_number: z
    .string()
    .trim()
    .min(3, "Nomor versi minimal 3 karakter (mis. 1.0.1).")
    .max(50, "Nomor versi maksimal 50 karakter.")
    .regex(
      /^v?\d+\.\d+(\.\d+)?$/i,
      "Gunakan format versi numerik yang valid (misal: 1.0.1 atau 2.0.0).",
    ),
  update_type: z.enum(["minor_patch", "content_update"], {
    message: "Pilih tipe pembaruan Minor Patch atau Content Update.",
  }),
  changelog: z
    .string()
    .trim()
    .min(10, "Catatan perubahan versi minimal 10 karakter.")
    .max(3000, "Catatan perubahan versi maksimal 3000 karakter."),
  clone_latest_assets: z.boolean().default(true),
});

export const updateGameReleaseStatusSchema = z.object({
  release_status: z.enum(["unreleased", "released"], {
    message: "Status rilis harus Unreleased atau Released.",
  }),
  release_date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Gunakan format tanggal YYYY-MM-DD.")
    .nullable()
    .optional(),
});

export function getVersionUpdateTypeLabel(updateType?: string | null): string {
  switch (updateType) {
    case "minor_patch":
      return "Minor Patch (Perbaikan Ringan)";
    case "content_update":
      return "Content Update (Pembaruan Konten)";
    case "initial_release":
      return "Rilis Perdana";
    default:
      return "Pembaruan Versi";
  }
}

export function getReleaseStatusMeta(releaseStatus?: string | null): {
  label: string;
  badgeClass: string;
} {
  if (releaseStatus === "released") {
    return {
      label: "Tayang Publik (Released)",
      badgeClass:
        "border-state-success/30 bg-state-success-bg text-state-success",
    };
  }
  return {
    label: "Belum Dirilis (Unreleased)",
    badgeClass: "border-border-default bg-subtle text-ink-secondary",
  };
}

export function hasActiveNonTerminalSubmission(
  versions: DeveloperVersionSummary[],
): boolean {
  return versions.some((version) =>
    (version.submissions ?? []).some(
      (sub) => sub.status !== "approved" && sub.status !== "rejected",
    ),
  );
}
