# [TECH SPEC] [FEAT] Issue #7: Backend Developer Profile Registration, Admin Verification API & OpenAPI Contract (E1-S3a)
- **Target GitHub Issue:** #7
- **Branch Terkait:** `feature/issue-7-developer-verification-api`
- **Traceability (`PRD.md`):** `[Covers: FR-04, RULE-05, RULE-07, RULE-12, UJ-1, UJ-5]`
- **Prasasti Epik:** `docs/epics/epic-01-developer-verification.md` (Fase 1: `E1-S3a`)
- **Arsip Permanen:** `docs/specs/issue-07-feat-developer-verification-api.md`
- **Status Spec:** 🟢 `CLEAN` *(Adversarial Plan Review 3-Lensa selesai; seluruh 7 kelompok temuan deterministik & 3 keputusan `1A + 2A + 3A` telah dikunci bersama Developer)*

---

## 1. Ringkasan Konsensus & Tujuan Teknis
Tiket Fase 1 (`E1-S3a`) ini membangun layanan Backend REST API Laravel untuk alur **pendaftaran profil studio developer**, **perbaikan / pengajuan ulang profil (`Rejected ➔ Pending`)**, **pembaruan kontak studio terverifikasi**, serta **antrean & keputusan verifikasi oleh `Administrator`** (`FR-04`, `RULE-05`, `RULE-07`, `RULE-12`). Seluruh kontrak baru didokumentasikan lewat Dedoc Scramble ke `docs/api/openapi.json` agar Fase 2 (`E1-S3b` — Next.js UI `/developer/register` & `/admin/developers`) langsung melakukan *codegen* TypeScript secara *contract-first*.

### Keputusan Arsitektur Terkunci (`/design-review #7` + `/plan #7` Adversarial Gate)
1. **Concurrency Guard, External `try/catch`, & Zero Schema Churn pada `POST /api/v1/developer/profile`:**
   - Memanfaatkan tabel `developer_profiles` eksisting (`2026_12_12_000200_create_rbac_and_developer_tables.php`) dengan indeks `UNIQUE(user_id)` tanpa menambah migrasi baru.
   - `StoreDeveloperProfileRequest` menvalidasi `studio_name` (`required|string|min:2|max:150`), `country` (`required|string|min:2|max:100`), `website_url` (`nullable|string|url:http,https|max:255`), `contact_email` (`required|string|email|max:255`, lowercase trim), `contact_phone` (`nullable|string|max:50`), dan `supporting_document_note` (`nullable|string|max:2000`), dengan `prepareForValidation()` men-trim string dan mengubah `"" -> null` pada field opsional.
   - `DeveloperVerificationService::registerProfile()` membungkus `DB::transaction(...)` dengan **`try/catch (UniqueConstraintViolationException)` di luar blok transaksi** (selaras `AuthService.php`), memeriksa `DeveloperProfile::withTrashed()->where('user_id', $user->id)->lockForUpdate()->first()` (menolak `409 Conflict` `DEVELOPER_PROFILE_ALREADY_EXISTS`), mengunci baris user untuk memastikan status aktif & terverifikasi, serta mencatat audit log (`developer.profile_registered`). Role `developer` **tidak** diberikan saat pendaftaran awal; status dimulai dari `DeveloperVerificationStatus::Pending`.
2. **Kontrak Stateless `PATCH /api/v1/developer/profile` (`1A` + `3A` + Value-Diff Immutability):**
   - `UpdateDeveloperProfileRequest` bersifat **stateless** (tidak membaca status DB di luar lock untuk mencegah *TOCTOU*): aturan kolom `NOT NULL` (`studio_name`, `country`, `contact_email`) memakai `sometimes|required`, kolom opsional memakai `sometimes|nullable`, dan `prepareForValidation()` **hanya memproses key yang `$this->exists($field)`** agar field absen pada partial `PATCH` tidak tertimpa `null`.
   - `GET /api/v1/developer/profile` dan `PATCH /api/v1/developer/profile` sama-sama mengembalikan `404` `{ message, code: "DEVELOPER_PROFILE_NOT_FOUND" }` bila pengguna belum memiliki profil.
   - Di dalam `DeveloperVerificationService::updateOwnProfile()` (`DB::transaction()` dengan urutan lock `developer_profiles` ➔ `users`, re-verifikasi user aktif-terverifikasi):
     - **`Pending`:** Mutasi ditolak **`409 Conflict`** (`DEVELOPER_PROFILE_LOCKED`).
     - **`Rejected`:** Memperbarui hanya field yang dikirim dalam `$validated` (field inti `NOT NULL` yang tidak dikirim mempertahankan nilai tersimpan di DB, aman terhadap `SQLSTATE 23000`), me-reset `verification_status = Pending`, dan membersihkan `rejection_reason`, `verified_by`, serta `verified_at` menjadi `null`, lalu mencatat `developer.profile_resubmitted`.
     - **`Verified`:** Memeriksa *value-diff* terhadap nilai DB; jika `studio_name` atau `country` dikirim dengan nilai **berbeda** dari DB, tolak **`422 ValidationException`**. Hanya field kontak (`website_url`, `contact_email`, `contact_phone`, `supporting_document_note`) yang di-assign. Sesuai **Opsi `3A`**, bila `$lockedProfile->isDirty()` bernilai `false` (*no-op* 0 kolom berubah), kembalikan `200 OK` tanpa menulis entri kosong ke `audit_logs`; bila ada kolom berubah, simpan dan catat `developer.profile_contacts_updated`.
3. **Antrean Admin, Ordered Dual-Table Lock, Guard Soft-Delete, & Anti-Privilege Escalation:**
   - `AdminDeveloperVerificationController::index` memvalidasi query `verification_status` (`nullable|string|in:all,pending,verified,rejected`, default `'pending'` saat parameter tidak dikirim), `search` (`nullable|string|max:100`), dan `per_page` (`nullable|integer|min:1|max:100`, default `15`).
   - `DeveloperVerificationService::listDeveloperProfiles()` memakai eager load `with(['user:id,full_name,username,email,account_status', 'verifier:id,full_name,username'])`, membungkus klausa `OR` `search` (dengan SQL wildcard escaping `\`, `%`, `_`) di dalam `$query->where(function ($subQuery) ...)` agar tidak membocorkan filter status, dan mengurutkan antrean secara deterministik FIFO (`orderBy('created_at')->orderBy('id')`).
   - `VerifyDeveloperProfileRequest` menormalkan `verification_status` (`Str::lower(trim(...))`) dengan `Rule::in(['verified', 'rejected'])` (melarang `'pending'`), serta men-trim `rejection_reason` (`"" -> null` sebelum `required_if:verification_status,rejected|nullable|string|min:10|max:1000`).
   - `DeveloperVerificationService::verifyProfile()` berjalan dalam `DB::transaction()` (bebas siklus deadlock terhadap `AdminUserRoleService` yang hanya mengunci `users` berurutan ID):
     1. Mengunci baris `DeveloperProfile` target (`lockForUpdate()`).
     2. Mengunci baris `$actor` dan `$targetUser` di tabel `users` secara terurut `orderBy('id')->lockForUpdate()->get()`; melakukan *stale-actor re-check* (`403 FORBIDDEN_ROLE` bila `$actor` tidak lagi aktif/verified/admin).
     3. Guard null-dereference bila target `User` sudah di-soft-delete / absen (`! $lockedTargetUser instanceof User` ➔ **`409` `TARGET_USER_NOT_FOUND`**).
     4. Menolak *Self-Verification* (`$lockedActor->is($lockedTargetUser)` ➔ **`403` `SELF_VERIFICATION_FORBIDDEN`**).
     5. Menolak bila `verification_status !== DeveloperVerificationStatus::Pending` (**`409` `INVALID_VERIFICATION_TRANSITION`**).
     6. Menolak persetujuan `verified` bila `$lockedTargetUser->account_status === AccountStatus::Suspended` (**`409` `TARGET_USER_SUSPENDED`** secara konsisten).
     7. Saat `verified`: menyetel `verification_status = Verified`, `verified_by = $lockedActor->id` (*reviewer*), `verified_at = now()`, `rejection_reason = null`, memanggil `$lockedTargetUser->roles()->syncWithoutDetaching([$developerRole->id])` (melempar `RuntimeException` bila role `developer` belum ter-seed), lalu mencatat `admin.developer_verified` (`oldValues` + `newValues` menyertakan `'role_granted' => 'developer'`).
     8. Saat `rejected`: menyetel `verification_status = Rejected`, `verified_by = $lockedActor->id` (*last reviewed by*), `verified_at = null`, `rejection_reason = $rejectionReason`, lalu mencatat `admin.developer_rejected`.
4. **Serialisasi `DeveloperProfileResource` (`2A` Privasi Reviewer) & Scramble OpenAPI (`AppServiceProvider.php`):**
   - `DeveloperProfileResource` wajib memasang null-guard pada relasi `user` dan `verifier` (selaras `UserResource.php:28-31`) agar aman bila `User` atau `verifier` berstatus soft-deleted/null.
   - Sesuai **Opsi `2A`**, `verified_by` dan objek `verifier` (`whenLoaded('verifier')`) **hanya diekspos pada rute Admin (`$request->routeIs('api.v1.admin.*')`)** agar identitas staf Admin penolak tidak bocor ke endpoint *self-service* developer.
   - `UserResource` tetap tidak diubah (*0 breaking changes* untuk `E1-S2a`/`E1-S2b`).
   - `backend/app/Providers/AppServiceProvider.php` menambahkan aturan OpenAPI transformer untuk `api.v1.developer.profile.*` dan `api.v1.admin.developers.*` (`201` pada `POST`, skema respons `404` & `409`), selain anotasi PHPDoc `@tags` dan `@response` di controller.

---

## 2. Kontrak Endpoint REST API (`Contract-First` — `docs/api/openapi.json`)

| Method & Path | Middleware | Request / FormRequest | Ringkasan Respons |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/developer/profile` | `auth:sanctum`, `active_verified` | *(Tanpa body)* | `200` `{message, data: DeveloperProfileResource}` (tanpa `verified_by`/`verifier`) / `404` (`DEVELOPER_PROFILE_NOT_FOUND`) |
| `POST /api/v1/developer/profile` | `auth:sanctum`, `active_verified` | `StoreDeveloperProfileRequest` (`studio_name`, `country`, `website_url?`, `contact_email`, `contact_phone?`, `supporting_document_note?`) | `201` `{message, data: DeveloperProfileResource}` (`pending`) / `409` (`DEVELOPER_PROFILE_ALREADY_EXISTS`) / `422` |
| `PATCH /api/v1/developer/profile` | `auth:sanctum`, `active_verified` | `UpdateDeveloperProfileRequest` (stateless `sometimes`; trim/null per key hadir) | `200` `{message, data: DeveloperProfileResource}` / `404` (`DEVELOPER_PROFILE_NOT_FOUND`) / `409` (`DEVELOPER_PROFILE_LOCKED`) / `422` (ubah `studio_name`/`country` saat `verified`) |
| `GET /api/v1/admin/developers` | `auth:sanctum`, `active_verified`, `role:admin` | Query (`verification_status?`: `all\|pending\|verified\|rejected`, `search?`: max 100, `per_page?`: 1..100) | `200` Paginated `DeveloperProfileResource` (`data`, `links`, `meta`) + `user` & `verifier` (sort FIFO) / `422` |
| `PATCH /api/v1/admin/developers/{developerProfile}/verification` | `auth:sanctum`, `active_verified`, `role:admin` (`whereNumber('developerProfile')`) | `VerifyDeveloperProfileRequest` (`verification_status`: `verified\|rejected`, `rejection_reason?`: min 10 max 1000 saat `rejected`) | `200` `{message, data: DeveloperProfileResource}` + `user` & `verifier` / `403` (`SELF_VERIFICATION_FORBIDDEN` / `FORBIDDEN_ROLE`) / `404` / `409` (`INVALID_VERIFICATION_TRANSITION` / `TARGET_USER_SUSPENDED` / `TARGET_USER_NOT_FOUND`) / `422` |

### Skema Payload `AuditLogService::record`
| Action | `auditable` | `old_values` | `new_values` |
| :--- | :--- | :--- | :--- |
| `developer.profile_registered` | `DeveloperProfile` | `[]` (`null`) | `studio_name, country, website_url, contact_email, verification_status: 'pending'` |
| `developer.profile_resubmitted` | `DeveloperProfile` | field berubah + `verification_status: 'rejected', rejection_reason` | field baru + `verification_status: 'pending', rejection_reason: null` |
| `developer.profile_contacts_updated` | `DeveloperProfile` | hanya kolom kontak yang berubah (`getOriginal`) | nilai baru kolom kontak yang berubah (`getDirty`, skip jika 0 perubahan) |
| `admin.developer_verified` | `DeveloperProfile` | `verification_status: 'pending'` | `verification_status: 'verified', verified_by, verified_at, role_granted: 'developer'` |
| `admin.developer_rejected` | `DeveloperProfile` | `verification_status: 'pending'` | `verification_status: 'rejected', verified_by, rejection_reason` |

*(Catatan lintas-tiket untuk `E1-S4` [`RULE-07`]: Karena `E1-S2` membolehkan Admin memberi role `developer` manual lewat `/admin/users/{user}/roles`, gerbang izin Submit game di `E1-S4` kelak wajib mengecek **keduanya**: `$user->hasRole('developer') && $user->developerProfile?->verification_status === DeveloperVerificationStatus::Verified`.)*

---

## 3. Peta Berkas Terdampak (*Blast Radius*)

### A. Berkas Eksisting yang Dimodifikasi
- `backend/routes/api.php` — Daftarkan route group `/v1/developer/profile` dan `/v1/admin/developers` (`->whereNumber('developerProfile')`).
- `backend/app/Providers/AppServiceProvider.php` — Tambah Scramble operation transformer untuk `201`, `404`, dan `409` pada route `api.v1.developer.profile.*` & `api.v1.admin.developers.*`.
- `docs/api/openapi.json` — Ekspor ulang OpenAPI 3.1 via `php artisan scramble:export`.

*(Catatan: `DeveloperProfile` model dapat ditambah PHPDoc keterangan `verified_by`, sedangkan skema migrasi `developer_profiles`, `UserResource`, `EnsureUserIsActiveAndVerified`, dan `EnsureUserHasRole` tidak diubah.)*

### B. Berkas Baru yang Dibuat
- **Resource (`backend/app/Http/Resources/Api/V1/`):**
  - `DeveloperProfileResource.php`
- **FormRequests (`backend/app/Http/Requests/Api/V1/`):**
  - `Developer/StoreDeveloperProfileRequest.php`
  - `Developer/UpdateDeveloperProfileRequest.php`
  - `Admin/VerifyDeveloperProfileRequest.php`
- **Service (`backend/app/Services/`):**
  - `DeveloperVerificationService.php`
- **Controllers (`backend/app/Http/Controllers/Api/V1/`):**
  - `Developer/DeveloperProfileController.php`
  - `Admin/AdminDeveloperVerificationController.php`
- **Automated Tests (`backend/tests/Feature/Api/V1/`):**
  - `Developer/DeveloperProfileRegistrationTest.php`
  - `Admin/AdminDeveloperVerificationTest.php`

---

## 4. Urutan Eksekusi *Bottom-Up*

1. **Langkah 1 — Resource Serialization (`DeveloperProfileResource`):**
   - Buat `DeveloperProfileResource.php` dengan null-guard pada `user` (`whenLoaded`) dan `verifier` (`whenLoaded`), serta pembatasan field `verified_by` & `verifier` hanya saat `$request->routeIs('api.v1.admin.*')`.
2. **Langkah 2 — Input Validation (`FormRequest`):**
   - Buat `StoreDeveloperProfileRequest`, `UpdateDeveloperProfileRequest` (stateless, trim/null per key yang `$this->exists()`), dan `VerifyDeveloperProfileRequest` (`Rule::in(['verified', 'rejected'])` + trim `rejection_reason` sebelum `min:10`).
3. **Langkah 3 — Domain Service (`DeveloperVerificationService`):**
   - Implementasikan 5 method inti dengan external `try/catch (UniqueConstraintViolationException)`, ordered row locks (`developer_profiles` ➔ `users`), null-guard soft-deleted target user (`409`), *value-diff immutability*, *stale-actor check*, *self-verification lock*, *suspended target guard*, `syncWithoutDetaching` role `developer`, no-op skip pada audit update kontak (`isDirty()`), dan `AuditLogService::record`.
4. **Langkah 4 — Thin Controllers, Routes, & OpenAPI Export:**
   - Implementasikan `DeveloperProfileController` & `AdminDeveloperVerificationController` (query filter validation), daftarkan routes (`whereNumber('developerProfile')`), perbarui `AppServiceProvider::configureOpenApi()`, ekspor `docs/api/openapi.json` via `php artisan scramble:export`, dan verifikasi via `api_linter.py`, `api_scorecard.py --min-grade B`, serta `breaking_change_detector.py` vs `main`.
5. **Langkah 5 — Automated Verification (Pest & Pint):**
   - Tulis & jalankan `DeveloperProfileRegistrationTest.php` + `AdminDeveloperVerificationTest.php` (mencakup seluruh happy path, edge-case `403`/`404`/`409`/`422`, soft-deleted user/verifier, no-op audit skip, SQL wildcard search, dan anti-N+1), jalankan seluruh regresi `php artisan test`, dan `./vendor/bin/pint --test`.

---

## 5. Sisi Gelap & Biaya Laten (*Trade-Off Disclosure*)
- **Overhead Row Locking saat Verifikasi Admin:** Dual-table `lockForUpdate()` (`developer_profiles` + `users` `actor`/`target`) menjaga bebas *deadlock* dan *TOCTOU*, namun menambah waktu tunggu lock mikro bila Admin yang sama memverifikasi banyak pengajuan serentak.
- **Ketergantungan Seed Role `developer` & Catatan `E1-S4`:** Persetujuan developer melempar `RuntimeException` bila role `developer` belum ter-seed, dan `E1-S4` wajib mengecek kombinasi role `developer` + `verification_status === verified`.
- **Filter Default `pending` & Pembatasan Privasi Developer:** Default `pending` menjaga fokus antrean reviewer (UI `E1-S3b` perlu mengirim `verification_status=all` untuk riwayat), dan penyembunyian `verifier` di jalur developer menjaga privasi staf Admin penolak.
