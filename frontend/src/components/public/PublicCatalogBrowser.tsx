"use client";

import {
  ChevronLeft,
  ChevronRight,
  Filter,
  Loader2,
  RotateCcw,
  Search,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { PublicGameCard } from "@/components/public/PublicGameCard";
import { FormAlert } from "@/components/ui/FormAlert";
import { parseBffError } from "@/lib/bff-error";
import {
  buildCatalogQueryParams,
  parseCatalogSearchParams,
  type PublicAgeCode,
  type PublicCatalogFilters,
  type PublicCatalogResponse,
  type PublicGameMode,
  type PublicSortOption,
} from "@/lib/validators/public-catalog";

interface PublicCatalogBrowserProps {
  initialCatalog: PublicCatalogResponse;
  initialFilters: PublicCatalogFilters;
  initialError?: string | null;
}

const DEFAULT_FILTERS: PublicCatalogFilters = {
  search: "",
  age_category: [],
  genre: [],
  platform: [],
  game_mode: "",
  language: "",
  sort: "latest",
  page: 1,
};

export function PublicCatalogBrowser({
  initialCatalog,
  initialFilters,
  initialError = null,
}: PublicCatalogBrowserProps) {
  const pathname = usePathname();

  const [catalog, setCatalog] = useState<PublicCatalogResponse>(initialCatalog);
  const [filters, setFilters] = useState<PublicCatalogFilters>(initialFilters);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const executeQuery = useCallback(
    async (
      nextFilters: PublicCatalogFilters,
      syncHistory: boolean = true,
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setIsLoading(true);
      setErrorMessage(null);

      const params = buildCatalogQueryParams(nextFilters);
      const qs = params.toString();
      if (syncHistory && typeof window !== "undefined") {
        const nextUrl = qs ? `${pathname}?${qs}` : pathname;
        window.history.replaceState(null, "", nextUrl);
      }

      try {
        const response = await fetch(`/api/public/games${qs ? `?${qs}` : ""}`, {
          method: "GET",
          cache: "no-store",
          signal: controller.signal,
        });

        if (!response.ok) {
          const parsed = await parseBffError(response);
          setErrorMessage(parsed.message);
          return;
        }

        const payload = (await response.json()) as PublicCatalogResponse;
        setCatalog(payload);
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }
        setErrorMessage("Katalog game gagal dimuat. Periksa koneksi lalu coba kembali.");
      } finally {
        if (abortRef.current === controller) {
          setIsLoading(false);
        }
      }
    },
    [pathname],
  );

  useEffect(() => {
    function handlePopState() {
      const nextFilters = parseCatalogSearchParams(
        new URLSearchParams(window.location.search),
      );
      setFilters(nextFilters);
      void executeQuery(nextFilters, false);
    }

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
      abortRef.current?.abort();
    };
  }, [executeQuery]);

  function handleSearchChange(value: string) {
    const nextFilters: PublicCatalogFilters = {
      ...filters,
      search: value.slice(0, 100),
      page: 1,
    };
    setFilters(nextFilters);

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    debounceRef.current = setTimeout(() => {
      void executeQuery(nextFilters);
    }, 300);
  }

  function handleToggleAge(code: PublicAgeCode) {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    const exists = filters.age_category.includes(code);
    const nextAges = exists
      ? filters.age_category.filter((c) => c !== code)
      : [...filters.age_category, code];
    const nextFilters: PublicCatalogFilters = {
      ...filters,
      age_category: nextAges,
      page: 1,
    };
    setFilters(nextFilters);
    void executeQuery(nextFilters);
  }

  function handleToggleTaxonomy(field: "genre" | "platform", slug: string) {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    const current = filters[field];
    const exists = current.includes(slug);
    const nextList = exists
      ? current.filter((item) => item !== slug)
      : [...current, slug];
    const nextFilters: PublicCatalogFilters = {
      ...filters,
      [field]: nextList,
      page: 1,
    };
    setFilters(nextFilters);
    void executeQuery(nextFilters);
  }

  function handleSelectUpdate(partial: Partial<PublicCatalogFilters>) {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    const nextFilters: PublicCatalogFilters = {
      ...filters,
      ...partial,
      page: partial.page ?? 1,
    };
    setFilters(nextFilters);
    void executeQuery(nextFilters);
  }

  function handleResetFilters() {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    setFilters(DEFAULT_FILTERS);
    void executeQuery(DEFAULT_FILTERS);
  }

  const ageCategories = catalog.taxonomies.age_categories;
  const genres = catalog.taxonomies.genres;
  const platforms = catalog.taxonomies.platforms;

  const hasActiveFilters =
    Boolean(filters.search.trim()) ||
    filters.age_category.length > 0 ||
    filters.genre.length > 0 ||
    filters.platform.length > 0 ||
    Boolean(filters.game_mode) ||
    Boolean(filters.language.trim()) ||
    filters.sort !== "latest";

  return (
    <div className="space-y-6">
      <section
        aria-label="Pencarian dan Filter Katalog IGRS"
        className="space-y-4 rounded-xl border border-border-default bg-surface p-5 shadow-xs"
      >
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <label
              htmlFor="catalog-search-input"
              className="mb-1 block text-xs font-semibold text-ink-secondary"
            >
              Cari Judul Game atau Studio
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                id="catalog-search-input"
                type="search"
                maxLength={100}
                value={filters.search}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Mis. Pendekar, Garuda Studio..."
                className="h-10 w-full rounded-lg border border-border-default bg-surface pr-3 pl-9 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="catalog-game-mode"
              className="mb-1 block text-xs font-semibold text-ink-secondary"
            >
              Mode Permainan
            </label>
            <select
              id="catalog-game-mode"
              value={filters.game_mode}
              onChange={(e) =>
                handleSelectUpdate({
                  game_mode: e.target.value as PublicGameMode | "",
                })
              }
              className="h-10 w-full rounded-lg border border-border-default bg-surface px-3 text-sm text-ink focus:border-brand-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              <option value="">Semua Mode</option>
              <option value="single_player">Single-Player</option>
              <option value="multiplayer">Multiplayer</option>
              <option value="both">Single &amp; Multiplayer</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="catalog-sort"
              className="mb-1 block text-xs font-semibold text-ink-secondary"
            >
              Urutkan Hasil
            </label>
            <select
              id="catalog-sort"
              value={filters.sort}
              onChange={(e) =>
                handleSelectUpdate({
                  sort: e.target.value as PublicSortOption,
                })
              }
              className="h-10 w-full rounded-lg border border-border-default bg-surface px-3 text-sm text-ink focus:border-brand-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              <option value="latest">Terbaru Dirilis</option>
              <option value="oldest">Terlama Dirilis</option>
              <option value="min_age_asc">Usia IGRS Termuda</option>
              <option value="title_asc">Judul A - Z</option>
              <option value="title_desc">Judul Z - A</option>
            </select>
          </div>
        </div>

        <div className="space-y-3 border-t border-border-default pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              Klasifikasi Usia Resmi IGRS
            </span>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border-default bg-surface px-3 text-xs font-semibold text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset Filter</span>
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-2">
            {ageCategories.map((cat) => {
              const code = cat.code as PublicAgeCode;
              const checked = filters.age_category.includes(code);
              return (
                <label
                  key={cat.id}
                  className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold transition-colors ${
                    checked
                      ? "border-brand-primary bg-brand-subtle text-brand-primary"
                      : "border-border-default bg-canvas text-ink-secondary hover:bg-subtle"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => handleToggleAge(code)}
                    className="h-3.5 w-3.5 rounded border-border-default text-brand-primary"
                  />
                  <span>
                    {cat.code} ({cat.name})
                  </span>
                </label>
              );
            })}
          </div>

          {genres.length > 0 ? (
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-ink-secondary">
                Genre
              </span>
              <div className="flex flex-wrap gap-2">
                {genres.map((genre) => {
                  const checked = filters.genre.includes(genre.slug);
                  return (
                    <label
                      key={genre.id}
                      className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                        checked
                          ? "border-brand-primary bg-brand-subtle text-brand-primary"
                          : "border-border-default bg-canvas text-ink-secondary hover:bg-subtle"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggleTaxonomy("genre", genre.slug)}
                        className="h-3.5 w-3.5 rounded border-border-default text-brand-primary"
                      />
                      <span>{genre.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          ) : null}

          {platforms.length > 0 ? (
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-ink-secondary">
                Platform
              </span>
              <div className="flex flex-wrap gap-2">
                {platforms.map((platform) => {
                  const checked = filters.platform.includes(platform.slug);
                  return (
                    <label
                      key={platform.id}
                      className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                        checked
                          ? "border-brand-primary bg-brand-subtle text-brand-primary"
                          : "border-border-default bg-canvas text-ink-secondary hover:bg-subtle"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          handleToggleTaxonomy("platform", platform.slug)
                        }
                        className="h-3.5 w-3.5 rounded border-border-default text-brand-primary"
                      />
                      <span>{platform.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-ink-secondary tabular-nums">
          Menampilkan <strong className="text-ink">{catalog.data.length}</strong>{" "}
          dari <strong className="text-ink">{catalog.meta.total}</strong> game
          terklasifikasi &amp; dirilis
        </p>
        {isLoading ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-primary">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            Memperbarui katalog...
          </span>
        ) : null}
      </div>

      {errorMessage ? (
        <FormAlert variant="danger" message={errorMessage}>
          <button
            type="button"
            onClick={() => void executeQuery(filters)}
            className="inline-flex min-h-9 items-center rounded-lg border border-border-default bg-surface px-3 text-xs font-semibold text-ink hover:bg-subtle"
          >
            Coba Muat Ulang
          </button>
        </FormAlert>
      ) : null}

      {catalog.data.length === 0 ? (
        <div className="space-y-3 rounded-xl border border-dashed border-border-default bg-surface p-8 text-center">
          <p className="text-base font-semibold text-ink">
            Tidak ada game yang cocok dengan kriteria pencarian saat ini.
          </p>
          <p className="text-sm text-ink-secondary">
            Hanya game berstatus rilis publik dengan klasifikasi usia resmi IGRS
            yang ditampilkan di katalog ini.
          </p>
          <div>
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Reset Filter</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {catalog.data.map((game) => (
            <PublicGameCard key={game.id} game={game} />
          ))}
        </div>
      )}

      {catalog.meta.last_page > 1 ? (
        <nav
          aria-label="Navigasi halaman katalog"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-default bg-surface px-4 py-3 text-xs font-medium text-ink-secondary"
        >
          <span className="tabular-nums">
            Halaman {catalog.meta.current_page} dari {catalog.meta.last_page}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={filters.page <= 1 || isLoading}
              onClick={() => handleSelectUpdate({ page: filters.page - 1 })}
              className="inline-flex min-h-11 sm:min-h-10 items-center gap-1 rounded-lg border border-border-default bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-50"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              <span>Sebelumnya</span>
            </button>
            <button
              type="button"
              disabled={filters.page >= catalog.meta.last_page || isLoading}
              onClick={() => handleSelectUpdate({ page: filters.page + 1 })}
              className="inline-flex min-h-11 sm:min-h-10 items-center gap-1 rounded-lg border border-border-default bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-50"
            >
              <span>Berikutnya</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </nav>
      ) : null}
    </div>
  );
}
