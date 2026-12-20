import { z } from "zod";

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

export function buildPublicAssetProxyUrl(coverAssetId?: number | null): string | null {
  if (
    typeof coverAssetId !== "number" ||
    !Number.isSafeInteger(coverAssetId) ||
    coverAssetId < 1
  ) {
    return null;
  }
  return `/api/public/assets/${coverAssetId}`;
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
