# Tech Spec: Issue #37 — Backend Public Game Detail, 5-Aspect Community Rating & COI Guard API (`E3-S2a`)

## 1. Tujuan & Scope
Menyediakan kontrak API lengkap untuk Halaman Detail Game Publik (`/games/[slug]`) dan mekanisme *Community Rating* 5-aspek + ulasan tertulis (`FR-15`, `FR-16`, `RULE-01`, `RULE-03`, `RULE-06`):
1. **`GET /api/v1/public/games/{slug}` (`throttle:api-public`):**
   - Resolusi game berdasarkan `slug` (tanpa Route Model Binding implicit agar konsisten mengembalikan `404 PUBLIC_GAME_NOT_FOUND` anti-oracle jika `unreleased`, unclassified, studio non-verified, atau tidak ditemukan).
   - Mengembalikan metadata publik game, `studio` (`id`, `studio_name`, `country`), `official_age_category`, `published_version` + `version_history` (hanya versi yang memiliki submission `approved`, urut terbaru), `cover_asset_id` / `cover_url` + `screenshots[]` (`cover`/`screenshot` `image/%` milik versi terbit `approved` via `/api/v1/public/assets/{id}`), **`official_content_indicators`** (diambil dari `EvaluationDetail` pada submission versi terbit yang `approved` di mana `is_present = true`, lengkap dengan `severity` dan `evaluator_notes`? Tidak — cukup `indicator` (`id`, `code`, `name`, `description`) dan `severity` tanpa membocorkan identitas/catatan internal evaluator), serta **`community_rating_summary`** (`total_ratings`, `overall_average`, `aspects: { gameplay, visuals, audio, story, value }`, `distribution: { "5": int, "4": int, "3": int, "2": int, "1": int }`).
   - **DILARANG** menyertakan `ai_result` atau data submission `v2.0` yang belum approved (`RULE-01`, `RULE-03`).
2. **`GET /api/v1/public/games/{slug}/reviews` (`throttle:api-public`):**
   - Daftar ulasan terpaginasi (`per_page` `1..20`, default `10`) + sort (`latest`, `highest`, `lowest`) untuk game rilis publik tersebut (`RULE-03` visibility check -> `404 PUBLIC_GAME_NOT_FOUND`).
   - Mengembalikan `CommunityRatingResource`: `id`, `game_id`, `gameplay_rating`, `visuals_rating`, `audio_rating`, `story_rating`, `value_rating`, `overall_rating`, `review_title`, `review_body`, `created_at`, `updated_at`, serta `reviewer: { id, full_name, username, profile_picture }` (disanitasi tanpa `email`, hanya untuk user aktif yang tidak terarsip? Tidak — filter `whereHas('user', fn ($u) => $u->where('account_status', AccountStatus::Active))` atau sembunyikan ulasan user terarsip karena `User` memakai `SoftDeletes`).
3. **`GET /api/v1/games/{slug}/community-rating/me` (`auth:sanctum`, `active_verified`, `throttle:api-authenticated`):**
   - Memeriksa visibilitas `RULE-03` (`404` jika game belum rilis), mengevaluasi kelayakan `RULE-06` COI + role `player`, dan mengembalikan `{ can_rate: bool, conflict_reason: ?string, conflict_code: ?string, rating: ?CommunityRatingResource }`.
4. **`PUT /api/v1/games/{slug}/community-rating` (`auth:sanctum`, `active_verified`, `throttle:api-authenticated`):**
   - Upsert tepat 1 rating 5-aspek + ulasan tertulis per `(game_id, user_id)` dalam `DB::transaction()` (`lockForUpdate()`).
   - Menegakkan `RULE-06`: tolak `403 PLAYER_ROLE_REQUIRED` jika user tidak punya role `player`, `403 COI_SELF_RATING_FORBIDDEN` jika `$game->developerProfile->user_id === $user->id`, dan `403 COI_EVALUATOR_CONFLICT_FORBIDDEN` jika user pernah menjadi `evaluator_id` di `evaluations` atau `decided_by` di `rating_decisions` pada submission mana pun milik `$game`.
   - Menghitung `overall_rating = round(($g + $v + $a + $s + $val) / 5, 2)` di server. Jika user pernah menghapus lunak rating sebelumnya (`withTrashed()`), pulihkan + perbarui agar unique index `(game_id, user_id)` tidak pernah bentrok `1062`. Mencatat `AuditLog` (`community_rating.created` / `community_rating.updated`) dan mengembalikan `rating` + refreshed `summary`.
5. **`DELETE /api/v1/games/{slug}/community-rating` (`auth:sanctum`, `active_verified`, `throttle:api-authenticated`):**
   - Soft-delete rating aktif milik user pada game tersebut dalam `DB::transaction()` + mencatat `AuditLog` (`community_rating.deleted`), lalu mengembalikan refreshed `summary` (`404 COMMUNITY_RATING_NOT_FOUND` jika belum ada rating aktif).

## 2. Skema Migrasi `community_ratings`
- `2026_12_20_001000_create_community_ratings_table.php`:
  - `id`
  - `game_id` (`foreignId('game_id')->constrained('games')->restrictOnDelete()`)
  - `user_id` (`foreignId('user_id')->constrained('users')->restrictOnDelete()`)
  - `gameplay_rating`, `visuals_rating`, `audio_rating`, `story_rating`, `value_rating` (`unsignedTinyInteger`)
  - `overall_rating` (`decimal(3, 2)`)
  - `review_title` (`string('review_title', 150)->nullable()`)
  - `review_body` (`text('review_body')->nullable()`)
  - `timestamps()`, `softDeletes()`
  - `unique(['game_id', 'user_id'])`
  - `index(['game_id', 'deleted_at', 'created_at'])`

## 3. Guardrails Wajib (Revisi Adversarial Plan Review — `CLEAN WITH GUARDRAILS`)
1. **Inline Reviewer & Indicator Projections (`[HIGH-01]` & `[HIGH-02]`):** DILARANG memakai `UserResource` atau `EvaluationDetailResource` pada respons publik. Proyeksikan `reviewer` inline (`id`, `full_name`, `username`, `profile_picture` tersanitasi skema `http/https` -> `null` jika invalid) tanpa `email`, serta `official_content_indicators` inline (`indicator: { id, code, name, description }`, `severity`) tanpa `evaluator_notes` dan tanpa `aiResult`. `screenshots[]` hanya berisi `AssetType::Screenshot` milik versi terbit `approved`.
2. **Strict COI & Atomic Locking (`[HIGH-03]`):** Tidak memasang `role:player` middleware di route `/games/{slug}/community-rating*` (cegah bocor eksistensi game `Unreleased`). Cek `RULE-03` (`404 PUBLIC_GAME_NOT_FOUND`) lebih dulu, lalu dalam `DB::transaction()` kunci `Game` -> `User` (`with('roles')->lockForUpdate()`), cek ulang `RULE-03`, status `Active` + verified + `hasRole('player')` (`403 PLAYER_ROLE_REQUIRED`), cek developer pemilik (`developerProfile.user_id` **dan** `Submission::withTrashed()->where('submitted_by', ...)` -> `403 COI_SELF_RATING_FORBIDDEN`), cek riwayat evaluator (`evaluations` + `rating_decisions` dengan `withTrashed()` -> `403 COI_EVALUATOR_CONFLICT_FORBIDDEN`), baru kunci `CommunityRating::withTrashed()->lockForUpdate()` pada `PUT` dan `DELETE`.
3. **Strict-Mode SQL Summary Sync (`[HIGH-04]`):** `getSummaryForGame()` memakai 1 query agregasi kondisional **tanpa `GROUP BY`** + join `users` (`deleted_at IS NULL` & `account_status = active`). Saat 0 rating, kembalikan `total_ratings: 0`, `overall_average: null`, `aspects.*: null`, `distribution: { "5": 0, ..., "1": 0 }`.
4. **PreventLazyLoading, OpenAPI & Review Params (`[MEDIUM-01..03]`, `[LOW-01..02]`):**
   - Eager load `user` pada `PUT` & `GET /me` + `whenLoaded`/`relationLoaded()` di seluruh Resource.
   - `routes/api.php` tidak membatasi `{slug}` dengan regex agar slug non-standar tetap membalas `404 PUBLIC_GAME_NOT_FOUND`. `AppServiceProvider` melengkapi response schema OpenAPI (`403`, `404`, `422`, dan `distribution` object keys `"5".."1"`).
   - `GET /reviews` mendukung optional `has_review` boolean + tie-breaker `orderByDesc('id')`; `UpsertCommunityRatingRequest::prepareForValidation()` menormalisasi `"" -> null` dengan `review_body` `nullable|string|min:10|max:2000|required_with:review_title`.
   - Tambah index `['game_id', 'deleted_at', 'overall_rating']` dan catat `old_values`/`new_values` lengkap pada `AuditLog` termasuk saat *restore*.

## 4. Peta File Implementasi
1. `backend/database/migrations/2026_12_20_001000_create_community_ratings_table.php`
2. `backend/app/Models/CommunityRating.php`, `backend/app/Models/Game.php` (relasi `communityRatings()`), `backend/database/factories/CommunityRatingFactory.php`
3. `backend/app/Services/CommunityRatingService.php` & `backend/app/Services/PublicCatalogService.php` (helper `findVisiblePublicGameBySlugOrFail(string $slug)`)
4. `backend/app/Http/Requests/Api/V1/Public/{PublicReviewsIndexRequest,UpsertCommunityRatingRequest}.php`
5. `backend/app/Http/Resources/Api/V1/{PublicGameDetailResource,CommunityRatingResource}.php`
6. `backend/app/Http/Controllers/Api/V1/{PublicCatalogController,CommunityRatingController}.php` & `backend/routes/api.php`
7. `backend/tests/Feature/Api/V1/Public/PublicGameDetailAndRatingTest.php`
8. `docs/api/openapi.json`
