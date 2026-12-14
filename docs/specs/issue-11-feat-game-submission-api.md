# [TECH SPEC] [FEAT] Issue #11: Backend Game Draft, Submission Wizard API, Private Storage & OpenAPI Contract (E1-S4a)
- **Target GitHub Issue:** #11
- **Branch Terkait:** `feature/issue-11-game-submission-api`
- **Traceability (`PRD.md`):** `[Covers: FR-05, FR-06, RULE-07, RULE-09, RULE-10, RULE-11, RULE-12, UJ-1]` & `BDR-003`
- **Prasasti Epik:** `docs/epics/epic-01-game-submission.md` (Fase 1: `E1-S4a`)
- **Arsip Permanen:** `docs/specs/issue-11-feat-game-submission-api.md`
- **Status Spec:** 🟢 `CLEAN` *(Tervalidasi Adversarial Plan Review 3-Lensa + Penetapan Opsi 10A)*

---

## 1. Ringkasan Konsensus & Tujuan Teknis
Tiket Fase 1 (`E1-S4a`) ini membangun layanan Backend REST API Laravel untuk alur **pengajuan game & manajemen *Draft* awal (`v1.0.0 InitialRelease`)**, **penyimpanan & *streaming* aset privat terotorisasi**, **deklarasi konten berbasis indikator IGRS**, ***Hard Delete* khusus *Draft***, serta **transisi atomik `Draft ➔ Submitted`** (`FR-05`, `FR-06`, `RULE-07`, `RULE-09`–`RULE-12`). Seluruh kontrak baru didokumentasikan lewat Dedoc Scramble ke `docs/api/openapi.json` agar Fase 2 (`E1-S4b` — Next.js *3-Step Submission Wizard*) dapat mengonsumsinya secara *contract-first*.

### Keputusan Arsitektur Terkunci (`/design-review #11` + Triase Adversarial Review — `1A, 2A, 3A, 4A, 5A, 10A`)
1. **Disk `'private'` Configurable (`'throw' => true`), Sanitasi Nama File, & *Driver-Aware Streaming* (`1A`, `BDR-003`):**
   - Menambahkan disk `'private'` pada `backend/config/filesystems.php` yang memakai `env('PRIVATE_FILESYSTEM_DRIVER', 'local')` (`root: storage_path('app/private')`, `'throw' => true`, tanpa `'serve' => true`, serta dukungan parameter `s3` fallback). Menambahkan `PRIVATE_FILESYSTEM_DRIVER=local` ke `backend/.env.example` (selaras dengan `PRD.md` `OQ-02` & `docs/epics/epic-01-game-submission.md`).
   - `PrivateAssetStorageService::stream()` memeriksa driver disk (`$disk = $gameAsset->storage_disk ?: 'private'`): bila driver adalah `local`, gunakan `response()->file($path, $headers)` (`Symfony BinaryFileResponse`) yang mendukung HTTP `Accept-Ranges: bytes` / `206 Partial Content` untuk *video seeking* tanpa membebani RAM; bila non-`local` (`s3`), delegasikan ke `Storage::disk($disk)->response(...)`. Kedua jalur wajib mengirim `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store, must-revalidate`, dan `Content-Disposition: inline`.

2. **Laravel Policies (`403` Murni, `loadMissing`, & Guard Non-Null) vs Service Workflow (`409`) (`2A`, `10A`, `RULE-07`, `RULE-10`):**
   - Seluruh endpoint `/api/v1/developer/*` memakai middleware `['auth:sanctum', 'active_verified', 'throttle:api-authenticated']` **tanpa** `role:developer`, agar pengguna aktif terverifikasi email yang sudah memiliki `developer_profile` (status `pending`, `rejected`, atau `verified`) tetap bisa membuat, mengedit, mengunggah aset, dan menghapus *Draft* (`RULE-07`).
   - Membuat `GamePolicy`, `SubmissionPolicy`, dan `GameAssetPolicy` di `backend/app/Policies/` (dipanggil di controller via `Gate::authorize(...)`):
     - **Anti-Lazy-Loading & Non-Null Guard Wajib:** Setiap method policy **WAJIB** memanggil `$user->loadMissing('developerProfile')`, `$submission->loadMissing('gameVersion.game')`, atau `$gameAsset->loadMissing('submission.gameVersion.game')` sebelum membaca relasi, serta memeriksa:
       ```php
       $profile = $user->developerProfile;
       if (! $profile instanceof DeveloperProfile || $profile->trashed()) {
           return Response::deny('...', 'DEVELOPER_PROFILE_REQUIRED');
       }
       ```
       sebelum membandingkan `(int) $game->developer_profile_id === (int) $profile->id`.
     - **Pemisahan Tegas `403` vs `409`:** Policy **HANYA** memutuskan otorisasi (`403` via `Response::deny($message, $code)`, dilarang mengembalikan `409` atau `denyWithStatus(409)`). Seluruh penjagaan alur status (`409 SUBMISSION_LOCKED`, `409 DRAFT_DELETE_FORBIDDEN`, `409 ASSET_LIMIT_REACHED`, `409 INVALID_STATUS_TRANSITION`) dieksekusi di dalam `GameSubmissionService` (`DB::transaction() + lockForUpdate()`) melalui `HttpResponseException` (`abortJson()`).
     - `SubmissionPolicy::submit()`: mewajibkan kepemilikan studio game **dan** `developerProfile.verification_status === Verified` **dan** `$user->hasRole('developer')` (mengembalikan `Response::deny(..., 'DEVELOPER_NOT_VERIFIED')` ➔ HTTP `403`).
     - `GameAssetPolicy::stream()` (**Opsi 10A — Evaluator Draft Privacy**):
       - Pemilik studio game terkait (`$game->developer_profile_id === $profile->id`): diizinkan mengakses aset pada seluruh status submission (termasuk `Draft`).
       - `Admin` (`$user->hasRole('admin')`): diizinkan mengakses aset untuk tata kelola/moderasi.
       - `Evaluator` (`$user->hasRole('evaluator')`): **HANYA** diizinkan mengakses aset jika `$submission->status !== SubmissionStatus::Draft`; akses `Evaluator` ke aset `Draft` ditolak `403` (`ASSET_ACCESS_FORBIDDEN`).
       - Pihak lain: ditolak `403` (`ASSET_ACCESS_FORBIDDEN`).
   - Memperbarui `backend/bootstrap/app.php` pada `withExceptions` agar `AccessDeniedHttpException` (pembungkus `AuthorizationException`) meneruskan `{ message, code }` saat `$previous?->response()?->code()` terisi, dengan fallback aman (`'FORBIDDEN'` atau default exception renderer) ketika `$response?->code()` bernilai `null` (misalnya `FormRequest::authorize()` atau policy lain tanpa kode custom).
   - Di dalam `DB::transaction()` pada `submit()`, Service tetap melakukan re-verify `lockForUpdate()` terhadap `DeveloperProfile` & `User` (`Verified` + role `developer` + `Active` + verified email) demi mencegah *TOCTOU race condition*.

3. **Payload Wizard Step 1 & 3, Listing Developer Games, Server Slug Aman, & *Full-Sync* Deklarasi (`3A`):**
   - `GET /api/v1/developer/taxonomies` mengembalikan daftar `genres` (`orderBy('name')`), `platforms` (`orderBy('name')`), dan `classification_indicators` (`where('is_active', true)->orderBy('sort_order')` dengan eager load `defaultMinAgeCategory`).
   - `GET /api/v1/developer/games` memvalidasi query `status?` (`Rule::enum(SubmissionStatus::class)`, memfilter game berdasarkan status `latestSubmission`), `per_page?` (`integer|min:1|max:100`, default `15`), dan `page?` (`integer|min:1`), mengembalikan `AnonymousResourceCollection` paginasi `GameResource` (eager load `genres`, `platforms`, `latestSubmission.gameVersion`, serta hitung aset) milik `developer_profile` pengguna yang login (`[]` terpaginasi bila belum punya profil/game).
   - **Pembentukan Slug Aman & Unik:** Helper server membentuk base slug `Str::slug($title) ?: 'game'`, memotong base slug agar memiliki ruang suffix (`<= 220` karakter total kolom `games.slug`), lalu mengecek bentrokan menggunakan `Game::withTrashed()->where('slug', $candidate)->when($ignoreGameId, fn ($q) => $q->whereKeyNot($ignoreGameId))->exists()` dan menambahkan `-2`, `-3`, atau suffix acak bila bentrok.
   - `POST /api/v1/developer/games` menerima `title` (`2..200`), `description` (`min:20|max:5000`), `publisher_name?` (`max:150`), `game_mode` (`in:single_player,multiplayer,both`), `primary_language` (`max:50`), `genre_ids` (`array|min:1`, tiap item `distinct|exists:genres,id`), `platform_ids` (`array|min:1`, tiap item `distinct|exists:platforms,id`), serta `version_number` (`regex:/^v?\d+\.\d+(\.\d+)?$/i|max:50`, default `'1.0.0'`), dan `changelog?`. Dalam 1 transaksi dengan **explicit property assignment (`new Model()`)** untuk menghormati `#[Fillable]` ketat pada server-owned attributes (`developer_profile_id`, `game_id`, `game_version_id`, `submitted_by`, `attempt_number`, `status`, `submission_id`), server membuat:
     1. `Game` (`developer_profile_id = $profile->id`, `release_status = Unreleased`, `slug`).
     2. `GameVersion` (`game_id`, `version_number`, `update_type = InitialRelease`, `changelog`).
     3. `Submission` (`game_version_id`, `submitted_by = $user->id`, `attempt_number = 1`, `status = Draft`).
     4. Pivot `genres()->sync(...)` dan `platforms()->sync(...)`.
   - `PATCH /api/v1/developer/submissions/{submission}` bersifat *stateless* (`sometimes|required` untuk field wajib, `sometimes|nullable` untuk opsional), mengunci row `Submission`, `GameVersion`, dan `Game` via `lockForUpdate()` di dalam `DB::transaction()`, menolak `409 SUBMISSION_LOCKED` bila `status !== Draft`, dan bila `title` berubah memperbarui `slug` dengan `whereKeyNot($game->id)`.
   - `PUT /api/v1/developer/submissions/{submission}/declaration` (`UpsertContentDeclarationRequest`) bersifat ***Full Sync***:
     - Memvalidasi `additional_notes?` (`max:2000`), `confirmed_accurate` (`required|boolean`), serta `details` (`required|array|min:1`): tiap elemen memuat `indicator_id` (`distinct`, `exists:classification_indicators,id` dengan `is_active = true`), `is_present` (`required|boolean`), `severity` (`in:none,mild,moderate,strong`), dan `developer_notes?` (`max:1000`). Validasi silang menolak `is_present = true` dengan `severity = none` (`422`), dan menormalkan `is_present = false` menjadi `ContentSeverity::None`.
     - Jika `confirmed_accurate === true`, sistem **wajib memastikan seluruh `classification_indicators` aktif (`is_active = true`) tercakup** dalam `details`; jika ada indikator aktif yang hilang, tolak `422` sebelum menyimpan.
     - Di dalam `DB::transaction() + lockForUpdate()`, tolak `409 SUBMISSION_LOCKED` jika bukan `Draft`, lakukan upsert `ContentDeclaration` (`declared_by = $user->id`, `declared_at = $confirmed_accurate ? now() : null`), lalu **hapus baris `declaration_details` lama yang `indicator_id`-nya tidak ada di payload** sebelum upsert baris aktif terbaru (*true full sync*).

4. **Validasi Biner Upload `finfo`, Derivasi Ekstensi Server, & Proteksi IDOR Delete (`4A`, `RULE-10`):**
   - `UploadSubmissionAssetRequest` memvalidasi `asset_type` (`Rule::enum(AssetType::class)`), `sort_order?` (`integer|min:0|max:100`), dan `file` memakai MIME server (*magic-bytes* `finfo`):
     - `cover`, `screenshot`: `mimetypes:image/jpeg,image/png,image/webp` + cek `finfo`/`getimagesize()` (`<= 5120 KB` / `5 MB`; **tolak mutlak `image/svg+xml` & HTML**).
     - `document`: `mimetypes:application/pdf` (`<= 10240 KB` / `10 MB`).
     - `gameplay_video`, `story_video`, `trailer`: `mimetypes:video/mp4,video/webm` (`<= 51200 KB` / `50 MB`).
     - `audio`: `mimetypes:audio/mpeg,audio/ogg,audio/wav,audio/x-wav` (`<= 15360 KB` / `15 MB`).
   - **Derivasi Ekstensi Server & Sanitasi `original_filename`:**
     - Ekstensi file yang disimpan ke disk (`{$uuid}.{$ext}`) **100% diturunkan dari peta `finfo` MIME-to-extension sisi server** (`image/jpeg => jpg`, `image/png => png`, `image/webp => webp`, `application/pdf => pdf`, `video/mp4 => mp4`, `video/webm => webm`, `audio/mpeg => mp3`, `audio/ogg => ogg`, `audio/wav|audio/x-wav => wav`) — **DILARANG** mempercayai `$file->getClientOriginalExtension()`.
     - `original_filename` disanitasi (`basename()`, buang *control characters*, potong `mb_substr(..., 0, 255)`) sebelum disimpan.
   - Kuota per `Submission`: `cover` (`1`), `screenshot` (`10`), `gameplay_video` (`2`), `story_video` (`2`), `trailer` (`2`), `document` (`3`), `audio` (`3`). Di dalam `DB::transaction()` + `lockForUpdate()` pada `Submission`: jika `status !== Draft` ➔ `409 SUBMISSION_LOCKED`; jika kuota tipe aset penuh ➔ `409 ASSET_LIMIT_REACHED`.
   - File disimpan via `Storage::disk('private')->putFileAs("submissions/{$submission->id}", $file, "{$uuid}.{$ext}")` (menjamin return string non-kosong dengan `'throw' => true`); `GameAsset` dibuat via explicit property assignment (`submission_id`, `storage_disk = 'private'`, `storage_key`, dll.); bila insert DB gagal, file yang baru terunggah dihapus di blok `catch`.
   - **Proteksi IDOR `DELETE /api/v1/developer/submissions/{submission}/assets/{gameAsset}`:** Route menggunakan `->scopeBindings()` **dan** `GameSubmissionService::deleteAsset()` memverifikasi ulang `(int) $gameAsset->submission_id === (int) $submission->id` (lempar `404` bila tidak cocok) serta memeriksa `Submission->status === Draft` (`409 SUBMISSION_LOCKED`).

5. **`SubmissionStateMachine`, Ordered Reverse-FK *Hard Delete* (`withTrashed()`), `AuditLog`, & Scramble OpenAPI (`5A`):**
   - `SubmissionStateMachine` menampung peta resmi transisi `SubmissionStatus` (`RULE-09`) dan `assertTransition()` (`409 INVALID_STATUS_TRANSITION`).
   - `POST /api/v1/developer/submissions/{submission}/submit`: mengunci `DeveloperProfile`, `User`, dan `Submission` (`lockForUpdate()`), memverifikasi `Verified` + role `developer`, memeriksa kelengkapan minimum (metadata, `>= 1` Genre, `>= 1` Platform, `>= 1` Cover, `>= 1` Screenshot, serta `ContentDeclaration` terkonfirmasi `confirmed_accurate === true` yang mencakup seluruh `classification_indicators` aktif — atau `422` dengan pesan terstruktur bila kurang), mengubah status via `SubmissionStateMachine` menjadi `Submitted`, mengisi `submitted_at = now()`, dan mencatat `audit_logs`.
   - `DELETE /api/v1/developer/submissions/{submission}`: mengunci `Submission` (`lockForUpdate()`); bila `status !== Draft` tolak `409 DRAFT_DELETE_FORBIDDEN`; mencatat `developer.draft_deleted` di `audit_logs` terlebih dahulu; lalu menjalankan ordered `forceDelete()` di dalam `DB::transaction()`:
     - Menghapus `declaration_details` ➔ `content_declarations` ➔ mengumpulkan `(storage_disk ?: 'private', storage_key)` & `forceDelete()` `game_assets` (memakai `withTrashed()`) ➔ `forceDelete()` `submissions` ➔ mengecek `$gameVersion->submissions()->withTrashed()->count() === 0` lalu `forceDelete()` `game_versions` ➔ mengecek `$game->versions()->withTrashed()->count() === 0` lalu `genres()->detach()`, `platforms()->detach()`, dan `forceDelete()` `games`.
     - Seluruh file fisik dihapus lewat `DB::afterCommit()` menggunakan `$disk ?: 'private'` per item.
   - Mengaktifkan `Model::preventLazyLoading(! app()->isProduction())` di `AppServiceProvider::boot()` dan memperbaiki potensi lazy loading di seluruh codebase & test eksisting (`CoreSchemaIntegrityTest`, `MasterAndDemoSeederTest`), serta melengkapi Scramble OpenAPI transformers (ekstensi `200 ➔ 201` untuk `api.v1.developer.games.store` & `api.v1.developer.submissions.assets.store`, skema `multipart/form-data`, respons biner `200`/`206` pada `api.v1.assets.stream`, dan respons `403`/`404`/`409`) agar lolos `api_linter.py`, `api_scorecard.py --min-grade B`, dan `breaking_change_detector.py`.

---

## 2. Kontrak Endpoint REST API (`Contract-First` — `docs/api/openapi.json`)

| Method & Path | Middleware / Policy | Request / Validasi | Ringkasan Respons |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/developer/taxonomies` | `auth:sanctum`, `active_verified` | *(Tanpa body)* | `200` `{ data: { genres, platforms, classification_indicators } }` |
| `GET /api/v1/developer/games` | `auth:sanctum`, `active_verified` | Query (`status?`, `per_page? [1..100, default 15]`, `page?`) | `200` Paginated `AnonymousResourceCollection` (`GameResource` + `latestSubmission`) |
| `POST /api/v1/developer/games` | `auth:sanctum`, `active_verified`, `GamePolicy::create` | `StoreDraftGameRequest` | `201` `{ message, data: SubmissionResource }` (memuat `gameVersion.game` + pivots) / `403` / `422` |
| `GET /api/v1/developer/submissions/{submission}` | `auth:sanctum`, `active_verified`, `SubmissionPolicy::view` | Route model `{submission}` (`whereNumber`) | `200` `{ message, data: SubmissionResource }` (`game`, `assets`, `contentDeclaration.details`) / `403` / `404` |
| `PATCH /api/v1/developer/submissions/{submission}` | `auth:sanctum`, `active_verified`, `SubmissionPolicy::update` | `UpdateDraftSubmissionRequest` (`sometimes`) | `200` `{ message, data: SubmissionResource }` / `403` / `409` (`SUBMISSION_LOCKED`) / `422` |
| `DELETE /api/v1/developer/submissions/{submission}` | `auth:sanctum`, `active_verified`, `SubmissionPolicy::delete` | Route model `{submission}` (`whereNumber`) | `200` `{ message }` (*Hard Delete Draft* + `afterCommit`) / `403` / `409` (`DRAFT_DELETE_FORBIDDEN`) |
| `POST /api/v1/developer/submissions/{submission}/assets` | `auth:sanctum`, `active_verified`, `SubmissionPolicy::update` | `UploadSubmissionAssetRequest` (`multipart/form-data`: `asset_type`, `file`, `sort_order?`) | `201` `{ message, data: GameAssetResource }` / `403` / `409` (`SUBMISSION_LOCKED` / `ASSET_LIMIT_REACHED`) / `422` |
| `DELETE /api/v1/developer/submissions/{submission}/assets/{gameAsset}` | `auth:sanctum`, `active_verified`, `SubmissionPolicy::update`, `->scopeBindings()` | `{submission}` + `{gameAsset}` milik submission tsb (`whereNumber`) | `200` `{ message }` (`forceDelete` aset + `afterCommit` disk delete) / `403` / `404` / `409` (`SUBMISSION_LOCKED`) |
| `PUT /api/v1/developer/submissions/{submission}/declaration` | `auth:sanctum`, `active_verified`, `SubmissionPolicy::update` | `UpsertContentDeclarationRequest` (*Full Sync*) | `200` `{ message, data: ContentDeclarationResource }` / `403` / `409` (`SUBMISSION_LOCKED`) / `422` |
| `POST /api/v1/developer/submissions/{submission}/submit` | `auth:sanctum`, `active_verified`, `SubmissionPolicy::submit` | *(Tanpa body atau kosong)* | `200` `{ message, data: SubmissionResource }` (`status: submitted`) / `403` (`DEVELOPER_NOT_VERIFIED`) / `409` / `422` |
| `GET /api/v1/assets/{gameAsset}` | `auth:sanctum`, `active_verified`, `GameAssetPolicy::stream` | Route model `{gameAsset}` (`whereNumber`) | `200`/`206` Binary stream (`X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`) / `403` / `404` |

### Skema Payload `AuditLogService::record`
| Action | `auditable` | `old_values` | `new_values` |
| :--- | :--- | :--- | :--- |
| `developer.draft_created` | `Submission` | `null` | `game_id, game_version_id, title, version_number, status: 'draft'` |
| `developer.draft_updated` | `Submission` | kolom `Game`/`GameVersion` yang berubah | nilai baru kolom yang berubah (skip jika 0 perubahan) |
| `developer.asset_uploaded` | `GameAsset` | `null` | `submission_id, asset_type, mime_type, file_size_bytes` |
| `developer.asset_deleted` | `GameAsset` | `submission_id, asset_type, original_filename, storage_key` | `null` |
| `developer.declaration_saved` | `ContentDeclaration` | `confirmed_accurate` lama | `submission_id, confirmed_accurate, present_indicator_count` |
| `developer.submission_submitted` | `Submission` | `status: 'draft'` | `status: 'submitted', submitted_at, asset_count` |
| `developer.draft_deleted` | `Submission` | `game_id, game_version_id, title, asset_count` | `null` |

---

## 3. Peta Berkas Terdampak (*Blast Radius*)

### A. Berkas Eksisting yang Dimodifikasi
- `backend/config/filesystems.php` — Tambahkan konfigurasi disk `'private'` (`driver: env('PRIVATE_FILESYSTEM_DRIVER', 'local')`, `root: storage_path('app/private')`, `'throw' => true`, tanpa `'serve' => true`, plus dukungan fallback `s3`).
- `backend/.env.example` — Tambahkan `PRIVATE_FILESYSTEM_DRIVER=local`.
- `backend/bootstrap/app.php` — Tambahkan exception renderer untuk `AccessDeniedHttpException` (dan/atau `AuthorizationException`) agar `Response::deny($msg, $code)` mengembalikan JSON `{ message, code }` pada `api/*` dengan fallback aman jika `$response?->code()` adalah `null`.
- `backend/app/Models/DeclarationDetail.php` — Tambahkan trait `HasFactory` agar `DeclarationDetailFactory` bekerja konsisten.
- `backend/app/Providers/AppServiceProvider.php` — Aktifkan `Model::preventLazyLoading(! app()->isProduction())` + daftarkan Scramble operation transformers (`200 ➔ 201` untuk store games/assets, `multipart/form-data`, stream biner `200`/`206` di `api.v1.assets.stream`, dan error `403`/`404`/`409`).
- `backend/routes/api.php` — Daftarkan route group `/v1/developer/*` (`taxonomies`, `games`, `submissions/*` termasuk `->scopeBindings()` pada asset delete) dan `/v1/assets/{gameAsset}` (`->whereNumber(...)`).
- `backend/tests/Feature/Database/CoreSchemaIntegrityTest.php` & `backend/tests/Feature/Database/MasterAndDemoSeederTest.php` — Perbaiki akses relasi lazy-loaded (mis. eager load / `loadMissing` `developerProfile`) agar tetap hijau saat `Model::preventLazyLoading(true)` aktif di `APP_ENV=testing`.
- `docs/api/openapi.json` — Ekspor ulang OpenAPI 3.1 via `php artisan scramble:export`.

### B. Berkas Baru yang Dibuat
- **Policies (`backend/app/Policies/`):**
  - `GamePolicy.php`, `SubmissionPolicy.php`, `GameAssetPolicy.php`
- **Services & State Machine (`backend/app/Services/`):**
  - `SubmissionStateMachine.php`
  - `PrivateAssetStorageService.php`
  - `GameSubmissionService.php`
- **FormRequests (`backend/app/Http/Requests/Api/V1/Developer/`):**
  - `StoreDraftGameRequest.php`
  - `UpdateDraftSubmissionRequest.php`
  - `UploadSubmissionAssetRequest.php`
  - `UpsertContentDeclarationRequest.php`
- **Resources (`backend/app/Http/Resources/Api/V1/`):**
  - `TaxonomyResource.php` *(atau `GenreResource`, `PlatformResource`, `ClassificationIndicatorResource`)*
  - `GameAssetResource.php` *(tanpa membocorkan `storage_key` / path disk internal!)*
  - `ContentDeclarationResource.php` & `DeclarationDetailResource.php`
  - `GameVersionResource.php`, `GameResource.php`, `SubmissionResource.php`
- **Controllers (`backend/app/Http/Controllers/Api/V1/`):**
  - `Developer/TaxonomyController.php`
  - `Developer/DeveloperSubmissionController.php`
  - `Developer/DeveloperAssetController.php`
  - `AssetStreamController.php`
- **Factories & Automated Tests (`backend/database/factories/` & `backend/tests/`):**
  - `database/factories/DeclarationDetailFactory.php`
  - `tests/Unit/Services/SubmissionStateMachineTest.php` *(PHPUnit `Tests\TestCase`)*
  - `tests/Unit/Services/GameSubmissionServiceTest.php` *(PHPUnit `Tests\TestCase`)*
  - `tests/Feature/Api/V1/DeveloperSubmission/DeveloperDraftCrudTest.php` *(PHPUnit `Tests\TestCase`)*
  - `tests/Feature/Api/V1/DeveloperSubmission/PrivateAssetUploadAndStreamTest.php` *(PHPUnit `Tests\TestCase`)*
  - `tests/Feature/Api/V1/DeveloperSubmission/SubmissionDeclarationAndSubmitTest.php` *(PHPUnit `Tests\TestCase`)*

---

## 4. Rencana Eksekusi *Bottom-Up*

1. **Langkah 1 — Fondasi Disk `'private'`, Exception Renderer, Model `HasFactory`, & `SubmissionStateMachine`:**
   - Tambahkan disk `'private'` (`'throw' => true`, tanpa `'serve' => true`) di `config/filesystems.php` + `.env.example`, tambahkan handler JSON `code` dengan null-safe fallback untuk `AccessDeniedHttpException` di `bootstrap/app.php`, tambahkan `HasFactory` di `DeclarationDetail.php`, dan implementasikan `SubmissionStateMachine` murni (`RULE-09`).
2. **Langkah 2 — Policies (`RULE-07`, `RULE-10`, `10A`) & FormRequests (Validasi Biner `finfo` + Taksonomi):**
   - Implementasikan `GamePolicy`, `SubmissionPolicy`, dan `GameAssetPolicy` (seluruhnya menggunakan `loadMissing()`, guard `instanceof DeveloperProfile && !$profile->trashed()`, hanya mengembalikan `403` via `Response::deny`, serta Opsi `10A` memblokir `Evaluator` dari aset `Draft`).
   - Implementasikan 4 kelas `FormRequest` di `Api/V1/Developer/` dengan validasi silang `is_present` vs `severity` serta MIME raster tanpa SVG.
3. **Langkah 3 — Services (`PrivateAssetStorageService` & `GameSubmissionService`):**
   - Implementasikan `PrivateAssetStorageService` (peta ekstensi dari `finfo` MIME server, sanitasi `original_filename`, validasi return string non-kosong `putFileAs()`, `catch` orphan cleanup, `BinaryFileResponse` byte-range / `s3` fallback streaming).
   - Implementasikan `GameSubmissionService` (pembuatan atomik via explicit property assignment sesuai `#[Fillable]`, slug aman `<= 220` dengan `whereKeyNot()` + `withTrashed()`, proteksi IDOR delete asset, ordered reverse-FK *Hard Delete* memakai `withTrashed()` + `DB::afterCommit()`, *full sync* deklarasi konten, serta `lockForUpdate()` `Submit` + `AuditLogService`).
4. **Langkah 4 — Resources, Controllers, Routes, OpenAPI Scramble, & Audit Test Eksisting:**
   - Implementasikan API Resources (dengan null-guard dan tanpa membocorkan `storage_key`), 4 Controllers ramping dengan eager loading `with()`, daftarkan route di `routes/api.php` (dengan `->scopeBindings()` pada asset delete), perbarui `AppServiceProvider.php` (`preventLazyLoading` + Scramble transformers), perbaiki lazy-loading di `CoreSchemaIntegrityTest` & `MasterAndDemoSeederTest`, lalu ekspor `docs/api/openapi.json`.
5. **Langkah 5 — Automated Tests (`PHPUnit`) & Quality Gates (`/tdd` ➔ `/execute` ➔ `/review`):**
   - Pada `/tdd`, susun Unit Test & Feature Test PHPUnit (*Red*) memakai `RefreshDatabase` + Seeders/Factories + `Storage::fake('private')` (termasuk uji IDOR cross-submission delete, Evaluator akses `Draft` ditolak `403`, dan ekstensi derivasi server).
   - Pada `/execute`, implementasikan kode produksi hingga seluruh test hijau (`php artisan test`), jalankan `./vendor/bin/pint --test`, dan verifikasi `api_linter.py`, `api_scorecard.py --min-grade B`, serta `breaking_change_detector.py` terhadap `main`.

---

## 5. Sisi Gelap & Biaya Laten (*Trade-Offs*)
- **`Model::preventLazyLoading()` Global Non-Production:** Mengaktifkan pencegahan lazy-loading membantu menangkap N+1 lebih awal, sekaligus memaksa test dan kode lama (`CoreSchemaIntegrityTest`, `MasterAndDemoSeederTest`) selalu eksplisit melakukan eager load (`with`/`loadMissing`).
- **Overhead Thread PHP pada Streaming Video Lokal:** Memakai `BinaryFileResponse` memberi HTTP `206 Range` yang halus, tetapi saat banyak video diputar serentak di server dev `php artisan serve` single-threaded, request bisa mengantre (pada demo/produksi kelak cukup alihkan `PRIVATE_FILESYSTEM_DRIVER=s3`).
- **Disiplin Ordered *Hard Delete* `restrictOnDelete()`:** Setiap kali tabel anak baru ditambahkan ke `submissions` pada Epik 2 (`ai_results`, `evaluations`), urutan hapus di `GameSubmissionService::deleteDraft()` atau syarat `status === Draft` tetap aman karena entitas Epik 2 hanya tercipta sesudah `Submission` meninggalkan status `Draft`.
