import { z } from "zod";
import { sanitizeAvatarUrl } from "@/lib/avatar-url";
import type { components } from "@/types/openapi";

export type OpenApiPublicGameDetail =
  components["schemas"]["PublicGameDetailResource"];
export type OpenApiCommunityRating =
  components["schemas"]["CommunityRatingResource"];
export type OpenApiUpsertCommunityRatingRequest =
  components["schemas"]["UpsertCommunityRatingRequest"];

export const PUBLIC_GAME_SLUG_REGEX = /^[a-z0-9-]{1,220}$/;

export function isValidPublicGameSlug(slug: string): boolean {
  return PUBLIC_GAME_SLUG_REGEX.test(slug);
}

export const PUBLIC_IMAGE_MIME_ALLOWLIST = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const PUBLIC_AGE_CODES = ["SU", "3+", "7+", "13+", "15+", "18+"] as const;
export const PUBLIC_GAME_MODES = ["single_player", "multiplayer", "both"] as const;
export const PUBLIC_SORT_OPTIONS = [
  "latest",
  "oldest",
  "title_asc",
  "title_desc",
  "min_age_asc",
] as const;

export type PublicAgeCode = (typeof PUBLIC_AGE_CODES)[number];
export type PublicGameMode = (typeof PUBLIC_GAME_MODES)[number];
export type PublicSortOption = (typeof PUBLIC_SORT_OPTIONS)[number];

export interface PublicAgeCategory {
  id: number;
  code: string;
  name: string;
  min_age: number;
  description: string;
  sort_order: number;
}

export interface PublicTaxonomyItem {
  id: number;
  slug: string;
  name: string;
}

export interface PublicContentIndicator {
  id: number;
  code: string;
  name: string;
  description: string;
  sort_order: number;
  is_active: boolean;
  default_min_age_category?: {
    id: number;
    code: string;
    name: string;
    min_age: number;
  } | null;
}

export interface PublicGameCard {
  id: number;
  title: string;
  slug: string;
  description: string;
  publisher_name: string | null;
  game_mode: string;
  primary_language: string;
  release_status: string;
  release_date: string | null;
  studio: {
    id: number;
    studio_name: string;
    country: string;
  } | null;
  official_age_category: PublicAgeCategory | null;
  published_version: {
    id: number;
    version_number: string;
    published_at: string | null;
  } | null;
  genres: PublicTaxonomyItem[];
  platforms: PublicTaxonomyItem[];
  cover_asset_id: number | null;
  cover_url: string | null;
}

export interface PublicCatalogMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export interface PublicCatalogResponse {
  data: PublicGameCard[];
  links: {
    first: string | null;
    last: string | null;
    prev: string | null;
    next: string | null;
  };
  meta: PublicCatalogMeta;
  taxonomies: {
    age_categories: PublicAgeCategory[];
    genres: PublicTaxonomyItem[];
    platforms: PublicTaxonomyItem[];
  };
}

export interface PublicRatingGuideData {
  categories: PublicAgeCategory[];
  indicators: PublicContentIndicator[];
  disclaimer: {
    is_simulation: boolean;
    title: string;
    body: string;
  };
  stats: {
    released_games_count: number;
    verified_studios_count: number;
    categories_count: number;
  };
}

export interface PublicCatalogFilters {
  search: string;
  age_category: PublicAgeCode[];
  genre: string[];
  platform: string[];
  game_mode: PublicGameMode | "";
  language: string;
  sort: PublicSortOption;
  page: number;
  per_page?: number;
}

export const publicCatalogQuerySchema = z.object({
  search: z.string().trim().max(100, "Kata kunci maksimal 100 karakter.").optional(),
  age_category: z.array(z.enum(PUBLIC_AGE_CODES)).max(10).optional(),
  genre: z.array(z.string().trim().max(80).regex(/^[a-z0-9-]+$/)).max(20).optional(),
  platform: z.array(z.string().trim().max(80).regex(/^[a-z0-9-]+$/)).max(20).optional(),
  game_mode: z.enum(PUBLIC_GAME_MODES).optional(),
  language: z.string().trim().max(50).optional(),
  sort: z.enum(PUBLIC_SORT_OPTIONS).optional(),
  page: z.number().int().min(1).optional(),
  per_page: z.number().int().min(1).max(30).optional(),
});

function splitAndNormalizeTokens(
  values: string[],
  uppercase: boolean,
): string[] {
  const tokens: string[] = [];
  for (const val of values) {
    for (const part of val.split(",")) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      tokens.push(uppercase ? trimmed.toUpperCase() : trimmed.toLowerCase());
    }
  }
  return Array.from(new Set(tokens));
}

function readMultiParam(
  input: URLSearchParams | Record<string, string | string[] | undefined>,
  key: string,
  uppercase: boolean,
): string[] {
  if (input instanceof URLSearchParams) {
    const combined = [...input.getAll(key), ...input.getAll(`${key}[]`)];
    return splitAndNormalizeTokens(combined, uppercase);
  }

  const collected: string[] = [];
  for (const candidateKey of [key, `${key}[]`]) {
    const raw = input[candidateKey];
    if (typeof raw === "string") collected.push(raw);
    else if (Array.isArray(raw)) {
      for (const item of raw) {
        if (typeof item === "string") collected.push(item);
      }
    }
  }
  return splitAndNormalizeTokens(collected, uppercase);
}

function readSingleParam(
  input: URLSearchParams | Record<string, string | string[] | undefined>,
  key: string,
): string | undefined {
  if (input instanceof URLSearchParams) {
    return input.get(key) ?? undefined;
  }
  const raw = input[key];
  if (typeof raw === "string") return raw;
  if (Array.isArray(raw) && typeof raw[0] === "string") return raw[0];
  return undefined;
}

export function parseCatalogSearchParams(
  input: URLSearchParams | Record<string, string | string[] | undefined>,
): PublicCatalogFilters {
  const rawSearch = (
    readSingleParam(input, "search") ??
    readSingleParam(input, "q") ??
    ""
  )
    .trim()
    .slice(0, 100);

  const ageTokens = readMultiParam(input, "age_category", true).filter(
    (code): code is PublicAgeCode =>
      (PUBLIC_AGE_CODES as readonly string[]).includes(code),
  );
  const genreTokens = readMultiParam(input, "genre", false).filter((slug) =>
    /^[a-z0-9-]+$/.test(slug),
  );
  const platformTokens = readMultiParam(input, "platform", false).filter((slug) =>
    /^[a-z0-9-]+$/.test(slug),
  );

  const rawMode = (readSingleParam(input, "game_mode") ?? "").trim().toLowerCase();
  const gameMode = (PUBLIC_GAME_MODES as readonly string[]).includes(rawMode)
    ? (rawMode as PublicGameMode)
    : "";

  const language = (readSingleParam(input, "language") ?? "").trim().slice(0, 50);

  const rawSort = (readSingleParam(input, "sort") ?? "").trim().toLowerCase();
  const sort = (PUBLIC_SORT_OPTIONS as readonly string[]).includes(rawSort)
    ? (rawSort as PublicSortOption)
    : "latest";

  const rawPage = Number(readSingleParam(input, "page") ?? "1");
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;

  const rawPerPage = readSingleParam(input, "per_page");
  const parsedPerPage = rawPerPage ? Number(rawPerPage) : undefined;
  const perPage =
    parsedPerPage !== undefined &&
    Number.isInteger(parsedPerPage) &&
    parsedPerPage >= 1 &&
    parsedPerPage <= 30
      ? parsedPerPage
      : undefined;

  return {
    search: rawSearch,
    age_category: ageTokens,
    genre: genreTokens,
    platform: platformTokens,
    game_mode: gameMode,
    language,
    sort,
    page,
    per_page: perPage,
  };
}

export function buildCatalogQueryParams(filters: Partial<PublicCatalogFilters>): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.search && filters.search.trim()) {
    params.set("search", filters.search.trim());
  }
  for (const code of filters.age_category ?? []) {
    params.append("age_category[]", code);
  }
  for (const slug of filters.genre ?? []) {
    params.append("genre[]", slug);
  }
  for (const slug of filters.platform ?? []) {
    params.append("platform[]", slug);
  }
  if (filters.game_mode) {
    params.set("game_mode", filters.game_mode);
  }
  if (filters.language && filters.language.trim()) {
    params.set("language", filters.language.trim());
  }
  if (filters.sort && filters.sort !== "latest") {
    params.set("sort", filters.sort);
  }
  if (filters.page && filters.page > 1) {
    params.set("page", String(filters.page));
  }
  if (filters.per_page && filters.per_page !== 12) {
    params.set("per_page", String(filters.per_page));
  }
  return params;
}

export function buildPublicAssetProxyUrl(
  coverAssetId?: number | string | null,
): string | null {
  let numericId: number | null = null;
  if (typeof coverAssetId === "number") {
    numericId = coverAssetId;
  } else if (typeof coverAssetId === "string" && /^\d+$/.test(coverAssetId.trim())) {
    numericId = Number(coverAssetId.trim());
  }

  if (
    numericId === null ||
    !Number.isSafeInteger(numericId) ||
    numericId < 1
  ) {
    return null;
  }
  return `/api/public/assets/${numericId}`;
}

export function sanitizePublicCatalogPayload(
  raw: Record<string, unknown>,
): PublicCatalogResponse {
  const rawItems = Array.isArray(raw.data) ? raw.data : [];
  const data: PublicGameCard[] = rawItems.map((item) => {
    const card = item as PublicGameCard;
    const coverAssetId =
      typeof card.cover_asset_id === "number" && Number.isSafeInteger(card.cover_asset_id)
        ? card.cover_asset_id
        : null;

    return {
      id: Number(card.id),
      title: String(card.title ?? ""),
      slug: String(card.slug ?? ""),
      description: String(card.description ?? ""),
      publisher_name: card.publisher_name ?? null,
      game_mode: String(card.game_mode ?? "single_player"),
      primary_language: String(card.primary_language ?? "Indonesian"),
      release_status: String(card.release_status ?? "released"),
      release_date: card.release_date ?? null,
      studio: card.studio
        ? {
            id: Number(card.studio.id),
            studio_name: String(card.studio.studio_name ?? ""),
            country: String(card.studio.country ?? ""),
          }
        : null,
      official_age_category: card.official_age_category ?? null,
      published_version: card.published_version
        ? {
            id: Number(card.published_version.id),
            version_number: String(card.published_version.version_number ?? ""),
            published_at: card.published_version.published_at ?? null,
          }
        : null,
      genres: Array.isArray(card.genres) ? card.genres : [],
      platforms: Array.isArray(card.platforms) ? card.platforms : [],
      cover_asset_id: coverAssetId,
      cover_url: buildPublicAssetProxyUrl(coverAssetId),
    };
  });

  const rawMeta = (raw.meta ?? {}) as Partial<PublicCatalogMeta>;
  const rawTax = (raw.taxonomies ?? {}) as Partial<PublicCatalogResponse["taxonomies"]>;

  return {
    data,
    links: { first: null, last: null, prev: null, next: null },
    meta: {
      current_page: Number(rawMeta.current_page ?? 1),
      last_page: Number(rawMeta.last_page ?? 1),
      per_page: Number(rawMeta.per_page ?? 12),
      total: Number(rawMeta.total ?? data.length),
    },
    taxonomies: {
      age_categories: Array.isArray(rawTax.age_categories) ? rawTax.age_categories : [],
      genres: Array.isArray(rawTax.genres) ? rawTax.genres : [],
      platforms: Array.isArray(rawTax.platforms) ? rawTax.platforms : [],
    },
  };
}

export const PUBLIC_REVIEW_SORT_OPTIONS = ["latest", "highest", "lowest"] as const;
export type PublicReviewSortOption = (typeof PUBLIC_REVIEW_SORT_OPTIONS)[number];

export type ContentSeverityLevel = "none" | "mild" | "moderate" | "strong";

export interface PublicGameScreenshot {
  id: number;
  original_filename: string;
  sort_order: number;
  image_url: string;
}

export interface PublicGameVersionHistoryItem {
  id: number;
  version_number: string;
  update_type: "initial_release" | "minor_patch" | "content_update";
  changelog: string | null;
  is_published_version: boolean;
  published_at: string | null;
}

export interface PublicOfficialContentIndicator {
  indicator: {
    id: number;
    code: string;
    name: string;
    description: string;
  };
  severity: ContentSeverityLevel;
}

export interface PublicCommunityRatingSummary {
  total_ratings: number;
  overall_average: number | null;
  aspects: {
    gameplay: number | null;
    visuals: number | null;
    audio: number | null;
    story: number | null;
    value: number | null;
  };
  distribution: Record<"5" | "4" | "3" | "2" | "1", number>;
}

export interface PublicGameDetail {
  id: number;
  title: string;
  slug: string;
  description: string;
  publisher_name: string | null;
  game_mode: string;
  primary_language: string;
  release_status: string;
  release_date: string | null;
  studio: {
    id: number;
    studio_name: string;
    country: string;
  } | null;
  official_age_category: PublicAgeCategory | null;
  published_version: {
    id: number;
    version_number: string;
    update_type: string;
    changelog: string | null;
    published_at: string | null;
  } | null;
  version_history: PublicGameVersionHistoryItem[];
  genres: PublicTaxonomyItem[];
  platforms: PublicTaxonomyItem[];
  cover_asset_id: number | null;
  cover_url: string | null;
  screenshots: PublicGameScreenshot[];
  official_content_indicators: PublicOfficialContentIndicator[];
  community_rating_summary: PublicCommunityRatingSummary;
}

export interface PublicCommunityRatingItem {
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
  reviewer: {
    id: number;
    full_name: string;
    username: string;
    profile_picture: string | null;
  } | null;
}

export interface PublicReviewsResponse {
  data: PublicCommunityRatingItem[];
  links: {
    first: null;
    last: null;
    prev: null;
    next: null;
  };
  meta: PublicCatalogMeta;
}

export type CommunityRatingEligibilityState =
  | { status: "guest" }
  | {
      status: "resolved";
      canRate: boolean;
      conflictCode: string | null;
      conflictReason: string | null;
      rating: PublicCommunityRatingItem | null;
    };

function safeFiniteScore(value: unknown): number {
  const num = Number(value ?? 0);
  return Number.isFinite(num) ? num : 0;
}

function normalizeNullableString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

const scoreFieldSchema = z
  .number({ message: "Pilih skor antara 1 sampai 5." })
  .int("Skor harus berupa bilangan bulat.")
  .min(1, "Skor minimal 1.")
  .max(5, "Skor maksimal 5.");

export const upsertCommunityRatingSchema = z
  .object({
    gameplay_rating: scoreFieldSchema,
    visuals_rating: scoreFieldSchema,
    audio_rating: scoreFieldSchema,
    story_rating: scoreFieldSchema,
    value_rating: scoreFieldSchema,
    review_title: z
      .union([z.string(), z.null()])
      .optional()
      .transform(normalizeNullableString),
    review_body: z
      .union([z.string(), z.null()])
      .optional()
      .transform(normalizeNullableString),
  })
  .superRefine((val, ctx) => {
    if (val.review_title !== null) {
      if (val.review_title.length < 3) {
        ctx.addIssue({
          code: "custom",
          path: ["review_title"],
          message: "Judul ulasan minimal 3 karakter.",
        });
      } else if (val.review_title.length > 150) {
        ctx.addIssue({
          code: "custom",
          path: ["review_title"],
          message: "Judul ulasan maksimal 150 karakter.",
        });
      }

      if (val.review_body === null) {
        ctx.addIssue({
          code: "custom",
          path: ["review_body"],
          message: "Isi ulasan wajib diisi jika judul ulasan dicantumkan.",
        });
      }
    }

    if (val.review_body !== null) {
      if (val.review_body.length < 10) {
        ctx.addIssue({
          code: "custom",
          path: ["review_body"],
          message: "Isi ulasan minimal 10 karakter.",
        });
      } else if (val.review_body.length > 2000) {
        ctx.addIssue({
          code: "custom",
          path: ["review_body"],
          message: "Isi ulasan maksimal 2000 karakter.",
        });
      }
    }
  });

export type UpsertCommunityRatingPayload = z.infer<
  typeof upsertCommunityRatingSchema
>;

function normalizePositiveInt(value: unknown): number | null {
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 1) {
    return value;
  }
  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    const parsed = Number(value.trim());
    return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : null;
  }
  return null;
}

function normalizeTaxonomyArray(raw: unknown): PublicTaxonomyItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const items: PublicTaxonomyItem[] = [];
  for (const entry of raw) {
    if (entry && typeof entry === "object") {
      const record = entry as Record<string, unknown>;
      const id = normalizePositiveInt(record.id);
      if (id !== null && typeof record.name === "string") {
        items.push({
          id,
          slug: typeof record.slug === "string" ? record.slug : String(id),
          name: record.name,
        });
      }
    }
  }
  return items;
}

function normalizeNullableFloat(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function sanitizeRatingSummary(
  raw: unknown,
): PublicCommunityRatingSummary {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const aspectsRaw = (
    obj.aspects && typeof obj.aspects === "object" ? obj.aspects : {}
  ) as Record<string, unknown>;
  const distRaw = (
    obj.distribution && typeof obj.distribution === "object" ? obj.distribution : {}
  ) as Record<string, unknown>;

  return {
    total_ratings: Math.max(0, Number(obj.total_ratings ?? 0) || 0),
    overall_average: normalizeNullableFloat(obj.overall_average),
    aspects: {
      gameplay: normalizeNullableFloat(aspectsRaw.gameplay),
      visuals: normalizeNullableFloat(aspectsRaw.visuals),
      audio: normalizeNullableFloat(aspectsRaw.audio),
      story: normalizeNullableFloat(aspectsRaw.story),
      value: normalizeNullableFloat(aspectsRaw.value),
    },
    distribution: {
      "5": Math.max(0, Number(distRaw["5"] ?? 0) || 0),
      "4": Math.max(0, Number(distRaw["4"] ?? 0) || 0),
      "3": Math.max(0, Number(distRaw["3"] ?? 0) || 0),
      "2": Math.max(0, Number(distRaw["2"] ?? 0) || 0),
      "1": Math.max(0, Number(distRaw["1"] ?? 0) || 0),
    },
  };
}

export function sanitizeCommunityRatingItem(
  raw: unknown,
): PublicCommunityRatingItem | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const id = normalizePositiveInt(obj.id);
  if (id === null) {
    return null;
  }

  let reviewer: PublicCommunityRatingItem["reviewer"] = null;
  if (obj.reviewer && typeof obj.reviewer === "object") {
    const rev = obj.reviewer as Record<string, unknown>;
    const revId = normalizePositiveInt(rev.id);
    if (revId !== null) {
      reviewer = {
        id: revId,
        full_name: typeof rev.full_name === "string" ? rev.full_name : "Pengguna IGRS",
        username: typeof rev.username === "string" ? rev.username : "user",
        profile_picture: sanitizeAvatarUrl(
          typeof rev.profile_picture === "string" ? rev.profile_picture : null,
        ),
      };
    }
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
    reviewer,
  };
}

export function sanitizePublicGameDetailPayload(
  raw: unknown,
): PublicGameDetail | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const wrapper = raw as Record<string, unknown>;
  const data =
    wrapper.data && typeof wrapper.data === "object"
      ? (wrapper.data as Record<string, unknown>)
      : wrapper;

  const id = normalizePositiveInt(data.id);
  const slug = typeof data.slug === "string" ? data.slug : "";
  if (id === null || !slug) {
    return null;
  }

  const coverAssetId = normalizePositiveInt(data.cover_asset_id);
  const screenshotsRaw = Array.isArray(data.screenshots) ? data.screenshots : [];
  const screenshots: PublicGameScreenshot[] = [];
  for (const entry of screenshotsRaw) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Record<string, unknown>;
    const assetId = normalizePositiveInt(item.id);
    const proxyUrl = buildPublicAssetProxyUrl(assetId);
    if (assetId === null || !proxyUrl) {
      continue;
    }
    screenshots.push({
      id: assetId,
      original_filename:
        typeof item.original_filename === "string"
          ? item.original_filename
          : `screenshot-${assetId}`,
      sort_order: Number(item.sort_order ?? 0),
      image_url: proxyUrl,
    });
  }

  const versionHistoryRaw = Array.isArray(data.version_history)
    ? data.version_history
    : [];
  const versionHistory: PublicGameVersionHistoryItem[] = [];
  for (const entry of versionHistoryRaw) {
    if (!entry || typeof entry !== "object") continue;
    const v = entry as Record<string, unknown>;
    const vid = normalizePositiveInt(v.id);
    if (vid === null) continue;
    const updateType =
      v.update_type === "minor_patch" || v.update_type === "content_update"
        ? v.update_type
        : "initial_release";
    versionHistory.push({
      id: vid,
      version_number:
        typeof v.version_number === "string" ? v.version_number : "1.0.0",
      update_type: updateType,
      changelog: typeof v.changelog === "string" ? v.changelog : null,
      is_published_version: Boolean(v.is_published_version),
      published_at: typeof v.published_at === "string" ? v.published_at : null,
    });
  }

  const indicatorsRaw = Array.isArray(data.official_content_indicators)
    ? data.official_content_indicators
    : [];
  const officialContentIndicators: PublicOfficialContentIndicator[] = [];
  for (const entry of indicatorsRaw) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    const ind =
      row.indicator && typeof row.indicator === "object"
        ? (row.indicator as Record<string, unknown>)
        : null;
    const indId = ind ? normalizePositiveInt(ind.id) : null;
    if (!ind || indId === null) continue;
    const severity =
      row.severity === "mild" ||
      row.severity === "moderate" ||
      row.severity === "strong"
        ? row.severity
        : "none";
    officialContentIndicators.push({
      indicator: {
        id: indId,
        code: typeof ind.code === "string" ? ind.code : "",
        name: typeof ind.name === "string" ? ind.name : "",
        description: typeof ind.description === "string" ? ind.description : "",
      },
      severity,
    });
  }

  const publishedRaw =
    data.published_version && typeof data.published_version === "object"
      ? (data.published_version as Record<string, unknown>)
      : null;
  const publishedId = publishedRaw ? normalizePositiveInt(publishedRaw.id) : null;

  const studioRaw =
    data.studio && typeof data.studio === "object"
      ? (data.studio as Record<string, unknown>)
      : null;
  const studioId = studioRaw ? normalizePositiveInt(studioRaw.id) : null;

  return {
    id,
    title: typeof data.title === "string" ? data.title : "",
    slug,
    description: typeof data.description === "string" ? data.description : "",
    publisher_name:
      typeof data.publisher_name === "string" ? data.publisher_name : null,
    game_mode:
      typeof data.game_mode === "string" ? data.game_mode : "single_player",
    primary_language:
      typeof data.primary_language === "string"
        ? data.primary_language
        : "Indonesian",
    release_status:
      typeof data.release_status === "string" ? data.release_status : "released",
    release_date:
      typeof data.release_date === "string" ? data.release_date : null,
    studio:
      studioRaw && studioId !== null
        ? {
            id: studioId,
            studio_name:
              typeof studioRaw.studio_name === "string"
                ? studioRaw.studio_name
                : "",
            country:
              typeof studioRaw.country === "string" ? studioRaw.country : "",
          }
        : null,
    official_age_category: sanitizeAgeCategory(data.official_age_category),
    published_version:
      publishedRaw && publishedId !== null
        ? {
            id: publishedId,
            version_number:
              typeof publishedRaw.version_number === "string"
                ? publishedRaw.version_number
                : "",
            update_type:
              typeof publishedRaw.update_type === "string"
                ? publishedRaw.update_type
                : "initial_release",
            changelog:
              typeof publishedRaw.changelog === "string"
                ? publishedRaw.changelog
                : null,
            published_at:
              typeof publishedRaw.published_at === "string"
                ? publishedRaw.published_at
                : null,
          }
        : null,
    version_history: versionHistory,
    genres: normalizeTaxonomyArray(data.genres),
    platforms: normalizeTaxonomyArray(data.platforms),
    cover_asset_id: coverAssetId,
    cover_url: buildPublicAssetProxyUrl(coverAssetId),
    screenshots,
    official_content_indicators: officialContentIndicators,
    community_rating_summary: sanitizeRatingSummary(data.community_rating_summary),
  };
}

function sanitizeAgeCategory(raw: unknown): PublicAgeCategory | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const cat = raw as Record<string, unknown>;
  const id = normalizePositiveInt(cat.id);
  const code = typeof cat.code === "string" ? cat.code.trim() : "";
  if (id === null || !code) {
    return null;
  }
  return {
    id,
    code,
    name: typeof cat.name === "string" ? cat.name : code,
    min_age: Number.isFinite(Number(cat.min_age)) ? Number(cat.min_age) : 0,
    description: typeof cat.description === "string" ? cat.description : "",
    sort_order: Number.isFinite(Number(cat.sort_order)) ? Number(cat.sort_order) : 0,
  };
}

export function sanitizePublicReviewsPayload(raw: unknown): PublicReviewsResponse {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const rawList = Array.isArray(obj.data) ? obj.data : [];
  const data: PublicCommunityRatingItem[] = [];
  for (const item of rawList) {
    const clean = sanitizeCommunityRatingItem(item);
    if (clean) {
      data.push(clean);
    }
  }

  const rawMeta = (obj.meta ?? {}) as Record<string, unknown>;
  return {
    data,
    links: { first: null, last: null, prev: null, next: null },
    meta: {
      current_page: Math.max(1, Number(rawMeta.current_page ?? 1) || 1),
      last_page: Math.max(1, Number(rawMeta.last_page ?? 1) || 1),
      per_page: Math.max(1, Number(rawMeta.per_page ?? 10) || 10),
      total: Math.max(0, Number(rawMeta.total ?? data.length) || 0),
    },
  };
}
