import type { Metadata } from "next";
import { Suspense } from "react";
import { PublicCatalogBrowser } from "@/components/public/PublicCatalogBrowser";
import { fetchPublicCatalogState } from "@/lib/public-server";
import { buildCatalogQueryParams } from "@/lib/validators/public-catalog";

export const metadata: Metadata = {
  title: "Katalog Game Publik IGRS",
  description:
    "Telusuri daftar game yang telah dirilis dan terklasifikasi resmi IGRS dengan live search serta multi-filter usia, genre, dan platform.",
};

async function PublicCatalogContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<Record<string, string | string[] | undefined>>;
}) {
  const rawParams = await searchParamsPromise;
  const result = await fetchPublicCatalogState(rawParams, 12);
  const canonicalKey = buildCatalogQueryParams(result.filters).toString();

  if (result.status === "unavailable") {
    return (
      <PublicCatalogBrowser
        key={`err-${canonicalKey}`}
        initialCatalog={{
          data: [],
          links: { first: null, last: null, prev: null, next: null },
          meta: { current_page: 1, last_page: 1, per_page: 12, total: 0 },
          taxonomies: { age_categories: [], genres: [], platforms: [] },
        }}
        initialFilters={result.filters}
        initialError={result.message}
      />
    );
  }

  return (
    <PublicCatalogBrowser
      key={canonicalKey || "default"}
      initialCatalog={result.catalog}
      initialFilters={result.filters}
    />
  );
}

export default function PublicGamesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          Katalog Game Publik IGRS
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-ink-secondary">
          Jelajahi seluruh game berstatus rilis publik yang telah memperoleh
          klasifikasi usia resmi IGRS.
        </p>
      </header>

      <Suspense
        fallback={
          <div className="space-y-4">
            <div className="h-36 w-full animate-pulse rounded-xl bg-subtle" />
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              <div className="h-64 animate-pulse rounded-xl bg-subtle" />
              <div className="h-64 animate-pulse rounded-xl bg-subtle" />
              <div className="h-64 animate-pulse rounded-xl bg-subtle" />
            </div>
          </div>
        }
      >
        <PublicCatalogContent searchParamsPromise={searchParams} />
      </Suspense>
    </div>
  );
}
