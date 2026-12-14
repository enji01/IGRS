# Tech Spec — Issue #21: Backend Revision Resubmission, Game Version Management & Release Visibility API (`E2-S3a`)

## 1. Tujuan & Batas Konteks
Menyediakan API backend terotorisasi dan kontrak OpenAPI (`docs/api/openapi.json`) untuk:
1. Pengajuan perbaikan dari status `revision_required` melalui baris `Submission` anak berantai (`parent_submission_id`, `attempt_number + 1`) yang mewarisi salinan aset privat & deklarasi konten (`confirmed_accurate = false`) sehingga histori Attempt sebelumnya (`assets`, `ai_results`, `evaluations`, `rating_decisions`) tetap *immutable* (`FR-10`, `RULE-09`, `RULE-11`, `RULE-12`).
2. Manajemen versi game baru (`v1.0 -> v2.0`) dengan pemisahan ketat `minor_patch` vs `content_update` (`FR-11`, `RULE-08`), di mana `minor_patch` mewajibkan adanya versi terklasifikasi resmi dan melewati AI Worker via transisi *fast-track* `Draft -> Submitted -> Validation -> WaitingForReview`, sedangkan `content_update` wajib men-dispatch `AnalyzeSubmissionJob`.
3. Kontrol publikasi game `unreleased` <-> `released` (`RULE-03`) yang terkunci `409 GAME_NOT_CLASSIFIED` sebelum game memiliki klasifikasi resmi & versi terbit, membekukan perubahan `title`/`slug` jika versi terbit sudah tayang (`PUBLISHED_GAME_TITLE_LOCKED`), serta menjaga versi terbit sebelumnya (`v1.0`) tetap aktif hingga `v2.0` disetujui Evaluator.
4. Endpoint detail game Developer (`GET /api/v1/developer/games/{game}`) dengan riwayat versi, attempt pengajuan, hasil AI/evaluasi, dan riwayat keputusan resmi tanpa mengubah kontrak `GameResource` (`GET /api/v1/developer/games`) dan tanpa memicu circular `$ref` atau `LazyLoadingViolationException`.

---

## 2. Desain Arsitektur, Endpoint API & Keamanan

### 2.1 Rute REST API v1 (`backend/routes/api.php`)
Semua endpoint berada di bawah grup `Route::prefix('developer')->middleware(['auth:sanctum', 'active_verified', 'throttle:api-authenticated'])`:
- `GET /api/v1/developer/games/{game}` (`whereNumber('game')`, `can('view', 'game')`) ➔ `DeveloperGameController::show`
- `POST /api/v1/developer/games/{game}/versions` (`whereNumber('game')`, `can('createVersion', 'game')`) ➔ `DeveloperGameController::storeVersion` (`201 Created`)
- `PATCH /api/v1/developer/games/{game}/release-status` (`whereNumber('game')`, `can('updateReleaseStatus', 'game')`) ➔ `DeveloperGameController::updateReleaseStatus` (`200 OK`)
- `POST /api/v1/developer/submissions/{submission}/revisions` (`whereNumber('submission')`, `can('createRevision', 'submission')`) ➔ `DeveloperSubmissionController::storeRevision` (`201 Created`)

### 2.2 Kebijakan Otorisasi & Soft-Delete Parent Guard
- **`404` Soft-Delete Guard:** Sebelum mengecek ownership/state pada `Submission`, pastikan parent `GameVersion` dan `Game` belum soft-deleted (`SUBMISSION_PARENT_NOT_FOUND` `404`), selaras dengan `EvaluatorReviewService`.
- **`GamePolicy`:** `view` memverifikasi studio aktif pemilik game; `createVersion` & `updateReleaseStatus` mewajibkan studio pemilik + `DeveloperVerificationStatus::Verified` + `$user->hasRole('developer')` (`403 DEVELOPER_NOT_VERIFIED`, `RULE-07`).
- **`SubmissionPolicy::createRevision`:** Identik dengan `submit` (studio pemilik + `Verified` + role `developer`).
- **TOCTOU Guard:** Di dalam setiap transaksi mutasi (`createRevision`, `createVersion`, `updateReleaseStatus`, `submit`), `User` dan `DeveloperProfile` dikunci `lockForUpdate()` dan status aktif/verifikasi/email dicek ulang.

### 2.3 Hierarki Locking Kanonis Tunggal (Anti-Deadlock AB-BA)
Untuk mencegah AB-BA deadlock antara aksi Developer dan Evaluator:
- **Seluruh** method transaksional pada `GameSubmissionService` (`updateDraft`, `uploadAsset`, `deleteAsset`, `upsertDeclaration`, `submit`, `deleteDraft`, `createRevision`, `createVersion`, `updateReleaseStatus`) **DAN** `EvaluatorReviewService` (`startEvaluation`, `saveAssessment`, `storeDecision`) wajib memakai urutan lock **top-down tunggal**:
  1. Resolve `game_id` non-locking terlebih dahulu bila parameter awalnya `Submission`.
  2. Lock `Game` (`ORDER BY id` — single row).
  3. Lock `GameVersion` (`ORDER BY id ASC`).
  4. Lock `Submission` (`ORDER BY id ASC`).
  5. Lock `Evaluation` / `ContentDeclaration` / `GameAsset` (`ORDER BY id ASC`).
  6. Lock `User` & `DeveloperProfile`.

### 2.4 Kloning Aset Privat & Deklarasi Aman (`PrivateAssetStorageService::copyToSubmission`)
- Menyalin seluruh `assets` aktif (`whereNull('deleted_at')`, urut `sort_order`, `id`) dari parent submission ke submission Draft baru dengan `storage_key` baru (`submissions/{targetId}/{uuid}.{ext}`).
- Penurunan ekstensi mengambil map `MIME_EXTENSION_MAP[$asset->mime_type]` dengan fallback `pathinfo`.
- Memeriksa keberadaan sumber (`!exists` melempar exception `ASSET_SOURCE_MISSING` yang di-map ke `409`), memakai `copy()` untuk disk sama dan `readStream`/`writeStream` (`fclose` di `finally`) untuk lintas disk, serta wajib memeriksa nilai return boolean `=== true`.
- Mencatat semua `storage_key` hasil salinan selama loop; blok `catch (Throwable)` menghapus seluruh file yang terlanjur disalin bila DB transaction gagal.
- Kloning `ContentDeclaration` memeriksa `null` dengan aman (`$sourceDeclaration !== null`) dan menyalin detail indikator ke baris `ContentDeclaration` baru dengan `declared_by = $lockedUser->id`, `confirmed_accurate = false`, dan `declared_at = null`.

### 2.5 Validasi & Aturan Versi, Revisi, dan Release Status
- **`StoreGameVersionRequest` (`POST /developer/games/{game}/versions`):**
  - `version_number`: `['required', 'string', 'max:50', 'regex:/^v?\d+\.\d+(\.\d+)?$/i']`. Di dalam lock transaksi, periksa `GameVersion::withTrashed()->where('game_id', $lockedGame->id)->where('version_number', $versionNumber)->exists()` -> lempar `422 ValidationException`.
  - `update_type`: `['required', 'string', Rule::in([VersionUpdateType::MinorPatch->value, VersionUpdateType::ContentUpdate->value])]` (`initial_release` ditolak `422`).
  - `changelog`: `['required', 'string', 'min:10', 'max:3000']`.
  - `clone_latest_assets`: `['sometimes', 'boolean']` (default `true`; mengkloning aset aktif & deklarasi dari submission terbaru pada game bila ada).
  - Tolak `409 ACTIVE_SUBMISSION_IN_PROGRESS` bila game memiliki pengajuan non-trashed berstatus selain terminal (`approved`, `rejected`).
  - Jika `minor_patch`: tolak `422 ValidationException` (`update_type`) apabila game belum memiliki `official_age_category_id` maupun `GameVersion` dengan `is_published_version = true`.
- **`createRevision` (`POST /developer/submissions/{submission}/revisions`):**
  - Tolak `409 INVALID_STATUS_TRANSITION` jika status submission target bukan `revision_required`.
  - Tolak `409 REVISION_ALREADY_EXISTS` jika versi tersebut memiliki submission non-trashed yang belum berstatus terminal/revisi (`draft`, `submitted`, `validation`, `ai_analysis`, `waiting_for_review`, `ai_unavailable`, `under_evaluation`) atau bila submission target sudah memiliki anak non-trashed (`parent_submission_id = $lockedSubmission->id`).
  - Hitung `attempt_number = ((int) Submission::withTrashed()->where('game_version_id', $lockedVersion->id)->max('attempt_number')) + 1`.
- **`deleteDraft` Protection:**
  - Tolak `409 DRAFT_DELETE_FORBIDDEN` bila submission draft memiliki anak `withTrashed()->where('parent_submission_id', $lockedSubmission->id)->exists()`.
- **`updateDraft` Title Stability (`RULE-03`):**
  - Jika game memiliki versi terbit (`is_published_version = true`) atau `release_status === Released`, percobaan mengubah `title` (yang memicu perubahan `slug` publik) ditolak `409 PUBLISHED_GAME_TITLE_LOCKED`.
- **Diferensiasi `submit()` (`RULE-08`) & `SubmissionStateMachine`:**
  - `SubmissionStateMachine` mengizinkan `Validation -> WaitingForReview`.
  - Pada `MinorPatch`: re-validasi di dalam lock bahwa `official_age_category_id !== null` dan versi terbit eksis (`409 MINOR_PATCH_REQUIRES_APPROVED_VERSION` bila gagal); lalu transisi berurutan `Draft -> Submitted -> Validation -> WaitingForReview` + audit log `developer.submission_submitted` & `system.minor_patch_fast_tracked` tanpa dispatch `AnalyzeSubmissionJob`.
  - Pada `InitialRelease` & `ContentUpdate`: tetap `Submitted` + dispatch `AnalyzeSubmissionJob::dispatch($submitted->id)->afterCommit()`.
- **`UpdateGameReleaseStatusRequest` (`PATCH /developer/games/{game}/release-status`):**
  - `release_status`: `['required', 'string', Rule::enum(GameReleaseStatus::class)]`.
  - `release_date`: `['nullable', 'date']`.
  - Tolak `409 GAME_NOT_CLASSIFIED` saat target `released` jika `official_age_category_id === null` atau tidak ada `GameVersion` aktif dengan `is_published_version = true`.
  - Saat berpindah ke `released`, `release_date` memakai input bila diberikan, atau mempertahankan nilai eksisting, atau default `now()->toDateString()`. Saat `unreleased`, memperbarui `release_date` hanya jika payload mengirim `release_date` secara eksplisit (termasuk `null`).
  - Catat audit log `developer.release_status_updated` (`old_values` & `new_values`).

### 2.6 Pemisahan Resource & OpenAPI (`AppServiceProvider.php`)
- **Pertahankan `GameResource`** tetap ramping khusus endpoint list (`GET /api/v1/developer/games`) tanpa menambahkan relasi `versions` agar kontrak OpenAPI `E1-S4` tidak berubah dan tidak menimbulkan circular ref.
- Buat resource terpisah:
  - `DeveloperGameDetailResource`: detail game, `genres`, `platforms`, `official_age_category`, `versions` (`DeveloperVersionSummaryResource`), dan `rating_decision_history` (atau riwayat keputusan ter-embed aman tanpa balik memuat `game`/`submission.gameVersion`).
  - Daftarkan seluruh transformer status `201`, `401`, `403`, `404`, `409`, `422` pada `AppServiceProvider.php` untuk `api.v1.developer.games.*` dan `api.v1.developer.submissions.revisions.store`, lalu ekspor ulang `docs/api/openapi.json`.

---

## 3. Peta Berkas & Pengujian
- **Services & Policies:**
  - `backend/app/Services/SubmissionStateMachine.php`
  - `backend/app/Services/PrivateAssetStorageService.php`
  - `backend/app/Services/GameSubmissionService.php`
  - `backend/app/Services/EvaluatorReviewService.php` *(penyelarasan lock hierarchy top-down)*
  - `backend/app/Policies/GamePolicy.php` & `backend/app/Policies/SubmissionPolicy.php`
- **Controllers, Requests, Resources, Providers & Routes:**
  - `backend/app/Http/Controllers/Api/V1/Developer/DeveloperGameController.php` *(baru)*
  - `backend/app/Http/Controllers/Api/V1/Developer/DeveloperSubmissionController.php`
  - `backend/app/Http/Requests/Api/V1/Developer/StoreGameVersionRequest.php` *(baru)*
  - `backend/app/Http/Requests/Api/V1/Developer/UpdateGameReleaseStatusRequest.php` *(baru)*
  - `backend/app/Http/Resources/Api/V1/DeveloperGameDetailResource.php` *(baru)*
  - `backend/app/Http/Resources/Api/V1/DeveloperVersionSummaryResource.php` *(baru)*
  - `backend/app/Http/Resources/Api/V1/DeveloperVersionSubmissionResource.php` *(baru)*
  - `backend/app/Providers/AppServiceProvider.php`
  - `backend/routes/api.php` & `docs/api/openapi.json`
- **Test Suites:**
  - `backend/tests/Unit/Services/SubmissionStateMachineTest.php`
  - `backend/tests/Unit/Services/GameSubmissionServiceTest.php`
  - `backend/tests/Feature/Api/V1/DeveloperSubmission/GameVersionAndRevisionTest.php` *(baru)*
