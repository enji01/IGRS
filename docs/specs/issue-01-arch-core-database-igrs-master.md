# [TECH SPEC] [ARCH] Issue #1: Inisialisasi Skema Database Relasional Inti, Master IGRS & Seeder Akun Demo
- **Target GitHub Issue:** #1
- **Branch Terkait:** arch/issue-1-core-database-igrs-master
- **Traceability (`PRD.md`):** [Covers: FR-01, RULE-02, RULE-05, RULE-11, RULE-12]
- **Arsip Permanen:** `docs/specs/issue-01-arch-core-database-igrs-master.md`
- **Status Adversarial Review:** `🟢 CLEAN` *(Seluruh temuan CRITICAL/WARNING dari tinjauan 3-Lensa telah diselesaikan)*

---

## 1. Ringkasan Konsensus & Tujuan Teknis
Tiket fondasi ini menyiapkan lapisan database MySQL 8.0 (`InnoDB` / `utf8mb4_unicode_ci`) pada stack aktual **Laravel `^13.17` / PHP `^8.3`** untuk **Epik 1** menggunakan strategi ***Phased Domain Core*** (~15 tabel inti: RBAC, Studio Developer, Master Klasifikasi IGRS Indonesia, Taksonomi, Game/Versi/Pengajuan/Aset/Deklarasi, serta `audit_logs` *append-only*).

### Keputusan Arsitektur Terkunci (`/design-review #1` + *Adversarial Review Resolution*)
1. **Evolusi `users` (`D1-A` & `D4-A`):** Tidak mengubah `0001_01_01_000000_create_users_table.php` yang sudah ter-commit di `main`. Migrasi `alter` baru me-*rename* `name` ➔ `full_name` (menghindari error MySQL strict `1364`), menambah `username` (unique), `profile_picture` (nullable), `account_status` (`active`, `suspended`), serta `deleted_at`. Verifikasi email menggunakan **`email_verified_at`** sebagai *Single Source of Truth*, dan `UNIQUE` standar MySQL menjaga `email`, `username`, serta `games.slug` dari *impersonation*.
2. **Normalisasi Deklarasi Konten:** Memisahkan `content_declarations` (header per `submission_id`) dan `declaration_details` (baris relasional per `indicator_id` dengan `UNIQUE(content_declaration_id, indicator_id)`).
3. **Siklus Revisi `1 GameVersion : N Submissions`:** Menggunakan `attempt_number` dengan `UNIQUE(game_version_id, attempt_number)` dan `parent_submission_id` agar tiap putaran revisi tidak menimpa data deklarasi atau bukti AI sebelumnya.
4. **Kolom Status & FK:** Menggunakan `VARCHAR(50)` terindeks di MySQL + *PHP 8.3 Backed Enum* di Laravel, serta `ON DELETE RESTRICT` pada rantai entitas bernilai audit (`games` ➔ `game_versions` ➔ `submissions` ➔ `game_assets` ➔ `content_declarations` ➔ `declaration_details`).
5. **`audit_logs` *Append-Only* Lapis Ganda (`D2-A`):** Menggunakan target polimorfik terindeks (`auditable_type`, `auditable_id`), *actor snapshot* (`actor_id` nullable `SET NULL`, `actor_type`, `actor_email` nullable, `actor_role` nullable), `old_values`/`new_values` JSON nullable, *redaction* field sensitif (`password`, `remember_token`, token API), guard `AuditLog::booted()` pada `updating`/`deleting`, **serta MySQL Trigger `BEFORE UPDATE` & `BEFORE DELETE`** (`SIGNAL SQLSTATE '45000'`).
6. **Isolasi Test DB Bebas Hardcode Kredensial (`D3-A`):** `backend/phpunit.xml` hanya mengunci `DB_CONNECTION=mysql` & `DB_DATABASE=igrs_test` dengan `force="true"`, sedangkan host/username/password diambil dari `backend/.env.testing` lokal (diabaikan di `backend/.gitignore`, dengan template `backend/.env.testing.example`).

---

## 2. Diagram Relasi Entitas (`erDiagram`)

```mermaid
erDiagram
    USERS ||--o{ USER_ROLES : "has"
    ROLES ||--o{ USER_ROLES : "assigned"
    USERS ||--o| DEVELOPER_PROFILES : "owns"
    DEVELOPER_PROFILES ||--o{ GAMES : "publishes"
    CLASSIFICATION_CATEGORIES ||--o{ GAMES : "official_rating"
    GAMES ||--o{ GAME_GENRE : "tagged"
    GENRES ||--o{ GAME_GENRE : "categorizes"
    GAMES ||--o{ GAME_PLATFORM : "targets"
    PLATFORMS ||--o{ GAME_PLATFORM : "hosts"
    GAMES ||--o{ GAME_VERSIONS : "versions"
    GAME_VERSIONS ||--o{ SUBMISSIONS : "attempts"
    SUBMISSIONS ||--o{ GAME_ASSETS : "attachments"
    SUBMISSIONS ||--o| CONTENT_DECLARATIONS : "declares"
    CONTENT_DECLARATIONS ||--o{ DECLARATION_DETAILS : "items"
    CLASSIFICATION_INDICATORS ||--o{ DECLARATION_DETAILS : "references"
    USERS ||--o{ AUDIT_LOGS : "acts_as_nullable"
```

---

## 3. Peta Berkas Terdampak (*Blast Radius*)

### A. Berkas Eksisting yang Dimodifikasi
- `backend/.gitignore` — Tambahkan `.env.testing` agar kredensial DB test lokal tidak pernah ter-commit ke Git.
- `backend/phpunit.xml` — Set `DB_CONNECTION=mysql` dan `DB_DATABASE=igrs_test` dengan `force="true"` (tanpa hardcode `root`/password).
- `backend/app/Models/User.php` — Tambahkan `SoftDeletes`, atribut Laravel 13 `#[Fillable(['username', 'full_name', 'email', 'password', 'profile_picture', 'account_status'])]`, `casts()` ke `AccountStatus::class`, serta relasi `roles()`, `developerProfile()`, dan helper `hasRole()` *(tanpa mengimpor `HasApiTokens` karena `laravel/sanctum` baru dipasang pada `E1-S2`)*.
- `backend/database/factories/UserFactory.php` — Sesuaikan kolom `username`, `full_name`, `account_status`, serta tambah state `suspended()`, `player()`, `verifiedDeveloper()`, `evaluator()`, `admin()`.
- `backend/database/seeders/DatabaseSeeder.php` — Hapus `Test User` non-idempoten; orkestrasi seeder master idempoten (`RoleSeeder`, `MasterClassificationSeeder`, `MasterTaxonomySeeder`) dan panggil `DemoUserSeeder` khusus jika `!app()->environment('production')`.

### B. Berkas Baru yang Dibuat
- **Konfigurasi Test Template:**
  - `backend/.env.testing.example` (template `DB_HOST=127.0.0.1`, `DB_PORT=3306`, `DB_DATABASE=igrs_test`, `DB_USERNAME=root`, `DB_PASSWORD=`) dan `backend/.env.testing` lokal (di-gitignore).
- **PHP Backed Enums (`backend/app/Enums/`):**
  - `AccountStatus.php` (`active`, `suspended`)
  - `DeveloperVerificationStatus.php` (`pending`, `verified`, `rejected`)
  - `GameReleaseStatus.php` (`unreleased`, `released`)
  - `VersionUpdateType.php` (`initial_release`, `minor_patch`, `content_update`)
  - `SubmissionStatus.php` (`draft`, `submitted`, `validation`, `ai_analysis`, `waiting_for_review`, `ai_unavailable`, `under_evaluation`, `revision_required`, `approved`, `rejected`)
  - `AssetType.php` (`cover`, `screenshot`, `gameplay_video`, `story_video`, `trailer`, `document`, `audio`)
  - `AssetVisibility.php` (`private`, `public`)
  - `ContentSeverity.php` (`none`, `mild`, `moderate`, `strong`)
  - `AuditActorType.php` (`human`, `system`)
- **Database Migrations (`backend/database/migrations/`) & Rincian Kolom Inti:**
  1. `2026_12_12_000100_add_igrs_fields_to_users_table.php`
     - `renameColumn('name', 'full_name')`, tambah `username` (`string`, `unique`), `profile_picture` (`string`, `nullable`), `account_status` (`string(50)`, default `active`, `index`), `softDeletes()`.
  2. `2026_12_12_000200_create_rbac_and_developer_tables.php`
     - `roles`: `id`, `slug` (`unique`), `name`, `description` (`nullable`), `timestamps`.
     - `user_roles`: `id`, `user_id` (FK `users` `CASCADE`), `role_id` (FK `roles` `CASCADE`), `UNIQUE(user_id, role_id)`, `timestamps`.
     - `developer_profiles`: `id`, `user_id` (`unique`, FK `users` `RESTRICT`), `studio_name`, `country` (`string(100)`), `website_url` (`nullable`), `contact_email`, `contact_phone` (`nullable`), `supporting_document_note` (`text` `nullable`), `verification_status` (`string(50)` `index`), `verified_by` (`nullable` FK `users` `SET NULL`), `verified_at` (`nullable`), `rejection_reason` (`text` `nullable`), `timestamps`, `softDeletes()`.
  3. `2026_12_12_000300_create_igrs_master_and_taxonomy_tables.php`
     - `classification_categories`: `id`, `code` (`string(20)` `unique`: `SU`, `3+`, `7+`, `13+`, `15+`, `18+`), `name`, `min_age` (`unsignedTinyInteger` `unique`), `description` (`text`), `sort_order` (`unsignedTinyInteger` `unique`), `is_active` (`boolean`), `timestamps`.
     - `classification_indicators`: `id`, `code` (`string(50)` `unique`), `name`, `description` (`text`), `default_min_age_category_id` (`nullable` FK `classification_categories` `SET NULL`), `sort_order` (`unsignedSmallInteger`), `is_active` (`boolean`), `timestamps`.
     - `genres`: `id`, `slug` (`unique`), `name`, `timestamps`.
     - `platforms`: `id`, `slug` (`unique`), `name`, `timestamps`.
  4. `2026_12_12_000400_create_games_and_versions_tables.php`
     - `games`: `id`, `developer_profile_id` (FK `developer_profiles` `RESTRICT`), `official_age_category_id` (`nullable` FK `classification_categories` `SET NULL`), `title`, `slug` (`unique`), `description` (`text`), `publisher_name` (`nullable`), `game_mode` (`string(50)`), `primary_language` (`string(50)`), `release_status` (`string(50)` `index`), `release_date` (`date` `nullable`), `timestamps`, `softDeletes()`.
     - `game_genre`: `game_id` (`CASCADE`), `genre_id` (`CASCADE`), primary/unique `(game_id, genre_id)`.
     - `game_platform`: `game_id` (`CASCADE`), `platform_id` (`CASCADE`), primary/unique `(game_id, platform_id)`.
     - `game_versions`: `id`, `game_id` (FK `games` `RESTRICT`), `version_number` (`string(50)`), `update_type` (`string(50)`), `changelog` (`text` `nullable`), `is_published_version` (`boolean` default `false` `index`), `published_at` (`timestamp` `nullable`), `timestamps`, `softDeletes()`, `UNIQUE(game_id, version_number)`.
     - *(Catatan Epik 2 `E2-S2`/`E2-S3`: Transisi `is_published_version = true` antar versi pada 1 `game_id` nanti wajib dikunci `lockForUpdate()` di dalam `DB::transaction()` agar hanya tepat 1 versi tayang pada satu waktu).*
  5. `2026_12_12_000500_create_submissions_assets_and_declarations_tables.php`
     - `submissions`: `id`, `game_version_id` (FK `game_versions` `RESTRICT`), `parent_submission_id` (`nullable` self-FK `submissions` `SET NULL`), `submitted_by` (FK `users` `RESTRICT`), `attempt_number` (`unsignedInteger` default `1`), `status` (`string(50)` `index`), `submitted_at` (`timestamp` `nullable`), `timestamps`, `softDeletes()`, `UNIQUE(game_version_id, attempt_number)`, index `(status, created_at)`.
     - `game_assets`: `id`, `submission_id` (FK `submissions` `RESTRICT`), `uploaded_by` (FK `users` `RESTRICT`), `asset_type` (`string(50)` `index`), `visibility` (`string(50)` `index`), `storage_disk` (`string(50)`), `storage_key` (`string(500)`), `original_filename` (`string(255)`), `mime_type` (`string(120)`), `file_size_bytes` (`unsignedBigInteger`), `sort_order` (`unsignedSmallInteger` default `0`), `timestamps`, `softDeletes()`.
     - `content_declarations`: `id`, `submission_id` (`unique`, FK `submissions` `RESTRICT`), `declared_by` (FK `users` `RESTRICT`), `additional_notes` (`text` `nullable`), `confirmed_accurate` (`boolean` default `false`), `declared_at` (`timestamp` `nullable`), `timestamps`.
     - `declaration_details`: `id`, `content_declaration_id` (FK `content_declarations` `RESTRICT`), `indicator_id` (FK `classification_indicators` `RESTRICT`), `is_present` (`boolean`), `severity` (`string(50)`), `developer_notes` (`text` `nullable`), `timestamps`, `UNIQUE(content_declaration_id, indicator_id)`.
  6. `2026_12_12_000600_create_audit_logs_table.php`
     - Kolom: `id`, `actor_id` (`nullable` FK `users` `SET NULL`), `actor_type` (`string(50)` `index`), `actor_email` (`string(255)` `nullable`), `actor_role` (`string(100)` `nullable`), `action` (`string(100)` `index`), `auditable_type` (`string(255)`), `auditable_id` (`unsignedBigInteger`), `old_values` (`json` `nullable`), `new_values` (`json` `nullable`), `ip_address` (`string(45)` `nullable`), `user_agent` (`text` `nullable`), `created_at` (`timestamp` `useCurrent()` `index`); **tanpa `updated_at` dan tanpa `deleted_at`**. Composite index `(auditable_type, auditable_id)`.
     - Trigger MySQL (`up()`): `trg_audit_logs_prevent_update` (`BEFORE UPDATE`) & `trg_audit_logs_prevent_delete` (`BEFORE DELETE`) melempar `SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_logs table is append-only'`; (`down()`): `DROP TRIGGER IF EXISTS` sebelum `Schema::dropIfExists('audit_logs')`.
- **Eloquent Models (`backend/app/Models/`):** `Role`, `DeveloperProfile`, `ClassificationCategory`, `ClassificationIndicator`, `Genre`, `Platform`, `Game`, `GameVersion`, `Submission`, `GameAsset`, `ContentDeclaration`, `DeclarationDetail`, `AuditLog` (menggunakan `#[Fillable([...])]` sesuai gaya Laravel 13, `const UPDATED_AT = null;`, redaksi field sensitif `REDACTED_FIELDS = ['password', 'remember_token', 'token', 'secret', 'api_key']`, dan guard `updating`/`deleting` melempar `LogicException`).
- **Factories (`backend/database/factories/`):** `DeveloperProfileFactory`, `GameFactory`, `GameVersionFactory`, `SubmissionFactory`, `GameAssetFactory`, `ContentDeclarationFactory`.
- **Seeders (`backend/database/seeders/`):** `RoleSeeder`, `MasterClassificationSeeder`, `MasterTaxonomySeeder`, `DemoUserSeeder` (membuat 4 akun demo lintas peran termasuk akun `developer` dengan `DeveloperProfile` berstatus `verified` + role `player` & `developer`).
- **Automated Tests (`backend/tests/Feature/Database/` & `backend/tests/Unit/Models/`):**
  - `CoreSchemaIntegrityTest.php`
  - `MasterAndDemoSeederTest.php`
  - `AuditLogImmutabilityTest.php`

---

## 4. Rencana Eksekusi *Bottom-Up*

1. **Langkah 1 — Isolasi Lingkungan Uji (`backend/.gitignore`, `backend/phpunit.xml`, `.env.testing`):**
   - Tambahkan `.env.testing` ke `backend/.gitignore`.
   - Buat `backend/.env.testing.example` dan salin ke `backend/.env.testing` lokal (`igrs_test`).
   - Perbarui `backend/phpunit.xml` hanya dengan `DB_CONNECTION=mysql` dan `DB_DATABASE=igrs_test` (`force="true"`).
   - Pastikan database kosong `igrs_test` tersedia di MySQL Laragon (`CREATE DATABASE IF NOT EXISTS igrs_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`).
2. **Langkah 2 — PHP Backed Enums:**
   - Buat 9 `BackedEnum` di `backend/app/Enums/`.
3. **Langkah 3 — Migrasi Skema MySQL 8.0 (*Phased Domain Core*):**
   - Tulis 6 migrasi berurutan lengkap dengan `InnoDB`, index, `UNIQUE` constraints, `ON DELETE RESTRICT`, kolom nullable pada `audit_logs`, dan trigger MySQL *append-only*.
4. **Langkah 4 — Eloquent Models & Guard *Append-Only* + Redaksi:**
   - Perbarui `User` (`#[Fillable]`, `SoftDeletes`, `roles()`, `developerProfile()`, `hasRole()` — tanpa Sanctum dulu) dan buat 13 Model baru.
   - Implementasikan `AuditLog::booted()` + helper sanitasi JSON untuk meredaksi field sensitif sebelum disimpan.
5. **Langkah 5 — Factories & Seeders Idempoten:**
   - Perbarui `UserFactory` (`full_name`, `username`, `account_status`) dan buat Factory domain inti.
   - Implementasikan `RoleSeeder`, `MasterClassificationSeeder` (6 kategori IGRS `SU`–`18+` + 8 indikator konten), `MasterTaxonomySeeder`, dan `DemoUserSeeder` (dilengkapi `DeveloperProfile` berstatus `verified` & multi-role `player`+`developer` yang hanya dipanggil pada lingkungan non-produksi).
6. **Langkah 6 — TDD & Verifikasi Akhir (`igrs_test`):**
   - Pada fase `/tdd` dan `/execute`, tulis tes gagal dulu (*Red*), implementasikan lapisan migrasi/model/seeder hingga hijau (*Green*), verifikasi `php artisan migrate:fresh --seed` 2× (idempoten), trigger `audit_logs` menolak `DB::table('audit_logs')->delete()`, serta jalankan `php artisan test` dan `php -l` / Pint.

---

## 5. Sisi Gelap & Biaya Laten (*Trade-Offs*)
- **Prasyarat Manual DB `igrs_test`:** Developer wajib membuat skema kosong `igrs_test` satu kali di MySQL Laragon agar `php artisan test` langsung terhubung tanpa error `1049 Unknown database`.
- **Konsekuensi `ON DELETE RESTRICT` pada *Hard Delete Draft* (`E1-S4`):** Penghapusan permanen *Draft* di `E1-S4` harus membersihkan berurutan dari child ke parent (`declaration_details` ➔ `content_declarations` ➔ `game_assets` ➔ `submissions`, serta `game_versions` & `games` + pivot jika merupakan *Draft* game baru yang belum pernah disubmit).
- **Konsekuensi Trigger MySQL pada `audit_logs`:** Operasi `DELETE` atau `UPDATE` langsung ke `audit_logs` via SQL/Query Builder akan ditolak MySQL (`SQLSTATE 45000`); pengujian tetap bisa me-reset DB menggunakan `migrate:fresh` / `DROP TABLE` / transaksi test.
- **Konsekuensi `SoftDeletes` + `UNIQUE` di `game_versions`:** Versi yang diarsipkan tetap mengunci nomor versinya pada game yang sama (tidak bisa membuat ulang `v1.0` duplikat setelah `v1.0` di-soft-delete kecuali di-restore).
