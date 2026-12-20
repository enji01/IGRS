# Tech Spec: Issue #33 — Backend Public Game Catalog, IGRS Rating Guide & Cover Stream API (`E3-S1a`)

## 1. Tujuan & Scope
Menyediakan REST API publik tanpa autentikasi bagi Etalase Publik IGRS (`/`, `/games`, `/rating-guide`, `/about`):
1. `GET /api/v1/public/games`: Katalog paginasi game `released` yang telah terklasifikasi IGRS (`official_age_category_id != null`), mendukung live search (`search` / alias `q` pada `title`, `publisher_name`, `description`, atau `developerProfile.studio_name`), multi-filter (**OR** di dalam filter array yang sama, **AND** lintas dimensi: `age_category[]`, `genre[]`, `platform[]`, `game_mode`, `language`), sorting aman (`latest`, `oldest`, `title_asc`, `title_desc`, `min_age_asc` dengan deterministic tie-breaker `games.id`), pagination (`page`, `per_page` `1..30`), serta mengembalikan `taxonomies` (`age_categories`, `genres`, `platforms`).
2. `GET /api/v1/public/rating-guide`: Panduan resmi 6 tingkatan klasifikasi usia IGRS urut `sort_order`, indikator konten aktif (eager load `defaultMinAgeCategory`), catatan penafian simulasi akademik (`RULE-02`), dan statistik publik (`released_games_count` memakai `applyPublicVisibilityScope` identik dengan katalog, `verified_studios_count`, `categories_count`).
3. `GET /api/v1/public/assets/{gameAsset}`: Endpoint stream gambar publik (`cover` atau `screenshot`, `mime_type` `image/%`, **tanpa** route model binding implicit demi anti-oracle) dengan respons `404 PUBLIC_ASSET_NOT_FOUND` seragam bila aset tidak milik submission `approved` dari `is_published_version = true` pada game `released` + `classified` + `!trashed` dari studio `verified` non-deleted. *(Catatan: semua asset tetap tersimpan sebagai `AssetVisibility::Private`; akses publik diverifikasi via relasi `Game` & `Submission` saat request.)*

## 2. Kontrak JSON Eksplisit
### `GET /api/v1/public/games` (`200 OK`)
```json
{
  "data": [
    {
      "id": 12,
      "title": "Ksatria Samudra",
      "slug": "ksatria-samudra",
      "description": "Game aksi petualangan...",
      "publisher_name": "Nusantara Pub",
      "game_mode": "single_player",
      "primary_language": "Indonesian",
      "release_status": "released",
      "release_date": "2026-12-10",
      "studio": { "id": 5, "studio_name": "Garuda Games", "country": "Indonesia" },
      "official_age_category": {
        "id": 4, "code": "13+", "name": "Usia 13+", "min_age": 13, "description": "...", "sort_order": 4
      },
      "published_version": {
        "id": 30, "version_number": "1.0.0", "published_at": "2026-12-10T10:00:00+00:00"
      },
      "genres": [{ "id": 1, "slug": "action", "name": "Action" }],
      "platforms": [{ "id": 1, "slug": "pc", "name": "PC" }],
      "cover_asset_id": 911,
      "cover_url": "http://.../api/v1/public/assets/911"
    }
  ],
  "links": { "...": "..." },
  "meta": { "current_page": 1, "last_page": 1, "per_page": 12, "total": 1 },
  "taxonomies": {
    "age_categories": [{ "id": 1, "code": "SU", "name": "Semua Umur", "min_age": 0, "description": "...", "sort_order": 1 }],
    "genres": [{ "id": 1, "slug": "action", "name": "Action" }],
    "platforms": [{ "id": 1, "slug": "pc", "name": "PC" }]
  }
}
```

### `GET /api/v1/public/rating-guide` (`200 OK`)
```json
{
  "message": "Public IGRS rating guide retrieved successfully.",
  "data": {
    "categories": [...],
    "indicators": [...],
    "disclaimer": {
      "is_simulation": true,
      "title": "Simulasi Sistem Pendukung Klasifikasi Usia Game Indonesia",
      "body": "Platform IGRS ini merupakan simulasi edukatif berbasis Permenkominfo No. 2 Tahun 2024 dan bukan penetapan klasifikasi hukum resmi pemerintah."
    },
    "stats": {
      "released_games_count": 12,
      "verified_studios_count": 4,
      "categories_count": 6
    }
  }
}
```

## 3. Arsitektur & Guardrails Wajib (Revisi Adversarial Plan Review)
1. **Anti-Oracle Asset Stream (`[CRITICAL-01]`):** Parameter route mentah `int $gameAsset` + `->whereNumber('gameAsset')` tanpa implicit Route Model Binding. Resolusi melalui **satu query tunggal** di `PublicCatalogService::resolvePublicAssetOrFail(int $assetId)` menggunakan `AssetType::Cover->value`, `AssetType::Screenshot->value`, `mime_type LIKE 'image/%'`, dan nested `whereHas` (tanpa filter `visibility` karena semua record tersimpan sebagai `AssetVisibility::Private`). Jika null, kembalikan response JSON `404` identik `PUBLIC_ASSET_NOT_FOUND`.
2. **Root Visibility Boundary & Search Grouping (`[CRITICAL-02]`):** Ekstrak `applyPublicVisibilityScope(Builder $query)` dan terapkan di `listGames()` serta `ratingGuide()` (`released_games_count`). Bungkus filter teks `search` di dalam closure `$query->where(function ($sub) ...)` dan escape wildcard LIKE (`\`, `%`, `_`).
3. **Repository-Verified Types (`[HIGH-01]`):** Validasi `game_mode` dengan `Rule::in(['single_player', 'multiplayer', 'both'])` (bukan enum fiktif `GameMode`), dan gunakan `DeveloperVerificationStatus::Verified`.
4. **Zero Lazy Loading & PII Isolation (`[HIGH-02]`):**
   - `PublicGameCardResource` memproyeksikan `studio` inline (`id`, `studio_name`, `country` — tanpa `email`, `phone`, atau `EvaluatorStudioSummaryResource`), dan menjaga semua relasi via `relationLoaded()`.
   - Eager loading `versions` (`is_published_version = true`, `orderByDesc('published_at')->orderByDesc('id')`) -> `submissions` (`status = approved`, `orderByDesc('id')`) -> `assets` (`asset_type = cover`, `orderBy('sort_order')->orderBy('id')`) **tanpa `->limit(1)`**.
   - `ratingGuide()` eager load `ClassificationIndicator::with('defaultMinAgeCategory')`.
5. **Collision-Free Sorting & Deterministic Tie-Breaker (`[HIGH-03]`):**
   - `min_age_asc`: `->orderBy(ClassificationCategory::select('min_age')->whereColumn('classification_categories.id', 'games.official_age_category_id'))` + `->orderBy('games.id')` (tanpa JOIN!).
   - `latest`: `->orderByRaw('COALESCE(games.release_date, DATE(games.created_at)) DESC')->orderByDesc('games.created_at')->orderByDesc('games.id')`.
6. **Scramble OpenAPI & Input Normalization (`[HIGH-04]` + `[MEDIUM-01]`):**
   - Operation transformer `api.v1.public.assets.stream` (`200 application/octet-stream`, `206`, `404`) di `AppServiceProvider::configureOpenApi()`.
   - `PublicGamesIndexRequest::prepareForValidation()` menormalisasi alias `q` -> `search`, comma-separated strings (`is_string()` guarded!) ke arrays uppercase (`age_category`) atau lowercase (`genre`, `platform`, `game_mode`, `sort`). Validasi `page` (`integer|min:1`), `per_page` (`integer|min:1|max:30`), `language` (`string|max:50`), dan exact lowercase match pada `LOWER(games.primary_language)`.

## 4. Peta File Implementasi
1. `backend/app/Providers/AppServiceProvider.php`: RateLimiter `api-public` (`120/min`) + Scramble `api.v1.public.assets.stream` operation transformer.
2. `backend/app/Http/Requests/Api/V1/Public/PublicGamesIndexRequest.php`
3. `backend/app/Services/PublicCatalogService.php`
4. `backend/app/Http/Resources/Api/V1/PublicGameCardResource.php`
5. `backend/app/Http/Controllers/Api/V1/PublicCatalogController.php`
6. `backend/routes/api.php`
7. `backend/tests/Feature/Api/V1/Public/PublicCatalogApiTest.php`
8. `docs/api/openapi.json`
