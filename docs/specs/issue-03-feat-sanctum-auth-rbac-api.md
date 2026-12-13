# [TECH SPEC] [FEAT] Issue #3: Backend Sanctum Auth, Verifikasi Email, Reset Password, Profil API & Multi-Role RBAC
- **Target GitHub Issue:** #3
- **Branch Terkait:** `feature/issue-3-sanctum-auth-rbac-api`
- **Traceability (`PRD.md`):** `[Covers: FR-02, FR-03, RULE-05, RULE-12]`
- **Prasasti Epik:** `docs/epics/epic-01-auth-rbac.md` (Fase 1: `E1-S2a`)
- **Arsip Permanen:** `docs/specs/issue-03-feat-sanctum-auth-rbac-api.md`
- **Status Spec:** 🟢 `CLEAN` *(Adversarial Plan Review 3-Lensa selesai; seluruh 8 temuan deterministik & 4 keputusan `D1-A..D4-A` telah dikunci bersama Developer)*

---

## 1. Ringkasan Konsensus & Tujuan Teknis
Tiket Fase 1 (`E1-S2a`) ini membangun seluruh layanan Backend REST API Laravel `13.x` untuk **autentikasi Sanctum Bearer Token**, **verifikasi email**, **reset password**, **manajemen profil akun**, serta **RBAC multi-role & manajemen akun oleh Administrator** sesuai `FR-02`, `FR-03`, `RULE-05`, dan `RULE-12`. Antarmuka UI Next.js disiapkan terpisah pada Fase 2 (`E1-S2b`) yang akan mengonsumsi langsung kontrak `docs/api/openapi.json` hasil tiket ini.

### Keputusan Arsitektur Terkunci (`/design-review #2` + `/plan #3` Adversarial Gate)
1. **Link Email *Frontend-First Callback* (`Next.js` ➔ `Laravel API`) & Relative Signed Route (`D2-A`):**
   - `VerifyEmail::createUrlUsing` membangkitkan tanda tangan **relatif** (`URL::temporarySignedRoute('api.v1.auth.verify-email', ..., absolute: false)`) lalu merakit URL callback `FRONTEND_URL/verify-email?id={id}&hash={hash}&expires={expires}&signature={signature}` agar validasi tidak pecah lintas `localhost` vs `127.0.0.1` vs *reverse proxy*.
   - `VerificationController` memakai middleware `signed:relative` (tanpa `EmailVerificationRequest` yang gagal `403` saat `$request->user()` null), mencari user via `User::findOrFail($id)`, memverifikasi `hash_equals(sha1($user->getEmailForVerification()), (string) $hash)`, menolak akun `Suspended` (`403 ACCOUNT_SUSPENDED`), dan mengembalikan `200` idempoten bila email sudah terverifikasi (`[C3-det]`).
   - `ResetPassword::createUrlUsing` menghasilkan `FRONTEND_URL/reset-password?token={token}&email={email}`; penyaluran email dev memakai `MAIL_MAILER=log` / Mailtrap (`0` token/URL leak di respons JSON).
2. **Keamanan Login, Registrasi, & Reset Password (`[W1]`, `[W2]`):**
   - Normalisasi `Str::lower(trim($email))` sebelum query DB maupun saat membentuk kunci `RateLimiter` (`auth-login`, `auth-reset`).
   - Pada `login`, verifikasi `Hash::check()` (termasuk *dummy* `Hash::check()` terhadap hash bcrypt statis saat `$user === null` guna mencegah *timing enumeration* pada `BCRYPT_ROUNDS=12`) ➔ kembalikan `401` seragam bila salah; hanya setelah password cocok, periksa `Suspended` (`403 ACCOUNT_SUSPENDED`) dan `unverified` (`403 EMAIL_NOT_VERIFIED`).
   - `POST /api/v1/auth/reset-password` wajib menolak akun `Suspended` (`403 ACCOUNT_SUSPENDED`).
   - Registrasi wajib melempar `RuntimeException` bila role `'player'` belum ter-seed (bukan `ModelNotFoundException` `404`), mengeksekusi pengiriman email verifikasi via `DB::afterCommit()`, dan mempertahankan `Rule::unique('users', ...)` mencakup baris *soft-deleted* (tanpa `withoutTrashed()`).
3. **Dual Native Middleware RBAC (`active_verified` + `role:slug1,slug2`) & Last-Admin Lock Anti-Deadlock (`[C1]`):**
   - `EnsureUserIsActiveAndVerified` (`active_verified`) memblokir akun `Suspended` (`403`, `ACCOUNT_SUSPENDED`) dan belum verifikasi email (`403`, `EMAIL_NOT_VERIFIED`).
   - `EnsureUserHasRole` (`role:a,b`) menggunakan semantik `OR` + `$user->loadMissing('roles:id,slug')` agar selalu akurat tanpa *N+1 query*.
   - `UpdateUserRolesRequest` memakai `prepareForValidation()` untuk melakukan *lowercase*, *trim*, dan deduplikasi `role_slugs` sebelum validasi `distinct` dan `exists:roles,slug` (`[N1]`).
   - `AdminUserRoleService` mengeksekusi mutasi role/status di dalam `DB::transaction()` dengan mengunci baris target **serta** seluruh baris admin aktif-terverifikasi (`roles.slug = 'admin'`, `account_status = Active`, `email_verified_at IS NOT NULL`, `deleted_at IS NULL`) memakai `orderBy('id')->lockForUpdate()->get()` (urutan ID deterministik mencegah *deadlock*) sebelum memvalidasi *self-demotion*, *self-suspend*, dan *last-admin lock* (`>= 1` admin aktif-terverifikasi).
4. **Token Sanctum & CORS Ketat (`[W4-det]`):**
   - `sanctum.expiration` = `env('SANCTUM_TOKEN_EXPIRATION', 10080)` (7 hari); `logout` mencabut `currentAccessToken()`, `updatePassword` mencabut token selain token aktif, dan `resetPassword` serta `Admin suspend` mencabut seluruh `tokens()`.
   - `RateLimiter`: `auth-login` & `auth-reset` (`5`/menit per `email+IP`), `auth-public` (`5`/menit per `IP`).
   - `config/cors.php` dikunci eksplisit: `paths => ['api/*']`, `allowed_origins => [config('app.frontend_url')]`, serta `allowed_methods` (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `OPTIONS`) dan `allowed_headers` (`Accept`, `Authorization`, `Content-Type`, `X-Requested-With`) eksplisit (terlarang `*`).
5. **Kontrak JSON Envelope (`snake_case` + Scramble OpenAPI) & `AuditLogService` (`[C2-det]`, `D1-A`, `D3-A`, `D4-A`):**
   - Pertahankan payload `snake_case` (`D3-A`) dengan envelope sukses `{"message": "...", "data": ...}` (dan pagination `data/links/meta` via `UserResource::collection`). `UpdateProfileRequest` mengizinkan `profile_picture` opsional `nullable|string|url:http,https|max:255` selaras kolom `users.profile_picture` (`VARCHAR(255)`).
   - Konfigurasi `config/scramble.php` + `Scramble::configure()` (`info.description`, `contact`, `BearerAuth` security scheme, serta dokumentasi eksplisit `summary`, `description`, & skema error `401/403/422` pada setiap endpoint) guna mengejar skor `>= Grade B` di `api_scorecard.py`.
   - `AuditLogService::record(string $action, Model $auditable, ?User $actor = null, array $oldValues = [], array $newValues = [], array $metadata = []): AuditLog` dipanggil eksplisit dalam `DB::transaction()`, aman lintas HTTP/CLI, membentuk `actor_role` deterministik (`$actor->roles->pluck('slug')->sort()->implode(',')`), dan mengandalkan hook `creating` di `AuditLog::booted()` untuk sanitasi nilai sensitif (`[C2-det]`).
   - Untuk `auth.login_failed`: jika email cocok dengan entitas `User`, catat ke `audit_logs` (`auditable_type = User::class`, `auditable_id = $user->id`); jika email tidak terdaftar, tulis ke `Log::warning('auth.login_failed_unknown_email', [...])` tanpa rahasia mentah agar skema `E1-S1` `NOT NULL` tetap utuh (`D1-A`).

---

## 2. Kontrak Endpoint REST API (`Contract-First` — `docs/api/openapi.json`)

| Method & Path | Middleware | Request / FormRequest | Ringkasan Respons |
| :--- | :--- | :--- | :--- |
| `POST /api/v1/auth/register` | `throttle:auth-public` | `RegisterRequest` (`full_name`, `username`, `email`, `password`, `password_confirmation`) | `201` `{message, data: {user}}` (role dipaksa `player`; email dikirim via `DB::afterCommit`) |
| `POST /api/v1/auth/login` | `throttle:auth-login` | `LoginRequest` (`email`, `password`, `device_name?`) | `200` `{message, data: {token, token_type: "Bearer", user}}` / `401` seragam (*constant-time*) / `403` (`EMAIL_NOT_VERIFIED` / `ACCOUNT_SUSPENDED`) |
| `GET /api/v1/auth/verify-email/{id}/{hash}` | `signed:relative`, `throttle:auth-public` | Relative signed query (`expires`, `signature`) | `200` `{message, data: {verified: true}}` (idempoten) / `403` invalid, expired, atau `ACCOUNT_SUSPENDED` |
| `POST /api/v1/auth/email/verification-notification` | `throttle:auth-public` | `ResendVerificationRequest` (`email`) | `200` generik (anti-enumeration; kirim ulang hanya bila user aktif ada & belum verified) |
| `POST /api/v1/auth/forgot-password` | `throttle:auth-public` | `ForgotPasswordRequest` (`email`) | `200` generik (anti-enumeration; kirim link reset bila user aktif ada) |
| `POST /api/v1/auth/reset-password` | `throttle:auth-reset` | `ResetPasswordRequest` (`token`, `email`, `password`, `password_confirmation`) | `200` `{message}` (cabut semua token Sanctum) / `403` (`ACCOUNT_SUSPENDED`) / `422` token invalid |
| `POST /api/v1/auth/logout` | `auth:sanctum` | *(Tanpa body)* | `200` `{message}` (cabut `currentAccessToken()` + audit log) |
| `GET /api/v1/auth/me` | `auth:sanctum`, `active_verified` | *(Tanpa body)* | `200` `{message, data: UserResource}` (memuat `roles` & `developerProfile` ringkas) |
| `PATCH /api/v1/profile` | `auth:sanctum`, `active_verified` | `UpdateProfileRequest` (`full_name`, `profile_picture?` URL `http/https`) | `200` `{message, data: UserResource}` (`username` & `email` diabaikan/read-only) |
| `PUT /api/v1/profile/password` | `auth:sanctum`, `active_verified` | `UpdatePasswordRequest` (`current_password`, `password`, `password_confirmation`) | `200` `{message}` (cabut token lain selain token aktif) |
| `GET /api/v1/admin/users` | `auth:sanctum`, `active_verified`, `role:admin` | Query (`search?`, `role?`, `account_status?`, `per_page?`) | `200` Paginated `UserResource` (`data`, `links`, `meta`) |
| `PATCH /api/v1/admin/users/{user}/roles` | `auth:sanctum`, `active_verified`, `role:admin` | `UpdateUserRolesRequest` (`role_slugs`: array non-empty ter-normalisasi) | `200` `{message, data: UserResource}` / `422` (*self-demotion* / *last-admin lock*) |
| `PATCH /api/v1/admin/users/{user}/status` | `auth:sanctum`, `active_verified`, `role:admin` | `UpdateUserStatusRequest` (`account_status`: `active`/`suspended`, `reason?`) | `200` `{message, data: UserResource}` / `422` (*self-suspend* / *last-admin lock*; cabut semua token saat suspend) |

---

## 3. Peta Berkas Terdampak (*Blast Radius*)

### A. Berkas Eksisting yang Dimodifikasi
- `backend/composer.json` & `backend/composer.lock` — Instal `laravel/sanctum`.
- `backend/.env` & `backend/.env.example` — Tambah `FRONTEND_URL=http://localhost:3000` & `SANCTUM_TOKEN_EXPIRATION=10080`.
- `backend/config/app.php` — Tambah `'frontend_url' => env('FRONTEND_URL', 'http://localhost:3000')`.
- `backend/bootstrap/app.php` — Daftarkan alias middleware `active_verified` (`EnsureUserIsActiveAndVerified`) & `role` (`EnsureUserHasRole`).
- `backend/app/Providers/AppServiceProvider.php` — Daftarkan `RateLimiter` (`auth-public`, `auth-login`, `auth-reset`), `VerifyEmail::createUrlUsing` (relative signed route), `ResetPassword::createUrlUsing`, dan `Scramble::configure()` (`BearerAuth` security scheme + metadata API).
- `backend/app/Models/User.php` — Implementasikan `MustVerifyEmail` dan tambahkan trait `HasApiTokens` (dari `Laravel\Sanctum\HasApiTokens`).
- `backend/routes/api.php` — Daftarkan 13 endpoint Auth, Profile, & Admin RBAC di bawah prefix `v1`.
- `docs/api/openapi.json` — Ekspor ulang OpenAPI 3.1 via `php artisan scramble:export`.

*(Catatan `[W3-det]`: `backend/config/auth.php` tidak perlu dimodifikasi karena `SanctumServiceProvider` mendaftarkan guard `sanctum` secara otomatis.)*

### B. Berkas Baru yang Dibuat
- **Config & Migrasi Sanctum:** `backend/config/sanctum.php`, `backend/config/cors.php` (terkunci eksplisit ke `config('app.frontend_url')`), `backend/config/scramble.php` (publish resmi), serta migrasi `*_create_personal_access_tokens_table.php`.
- **Middleware (`backend/app/Http/Middleware/`):**
  - `EnsureUserIsActiveAndVerified.php`
  - `EnsureUserHasRole.php`
- **FormRequests (`backend/app/Http/Requests/Api/V1/`):**
  - `Auth/RegisterRequest.php`, `Auth/LoginRequest.php`, `Auth/ResendVerificationRequest.php`, `Auth/ForgotPasswordRequest.php`, `Auth/ResetPasswordRequest.php`
  - `Profile/UpdateProfileRequest.php`, `Profile/UpdatePasswordRequest.php`
  - `Admin/UpdateUserRolesRequest.php` (dengan `prepareForValidation()`), `Admin/UpdateUserStatusRequest.php`
- **Services (`backend/app/Services/`):**
  - `AuditLogService.php` (`record()` deterministik lintas konteks HTTP/CLI; mengandalkan `AuditLog::booted()` hook `creating` untuk sanitasi)
  - `AuthService.php`
  - `ProfileService.php`
  - `AdminUserRoleService.php` (`DB::transaction()` + `orderBy('id')->lockForUpdate()` target & semua admin aktif-terverifikasi)
- **Resources & Controllers (`backend/app/Http/Resources/Api/V1/` & `Controllers/Api/V1/`):**
  - `RoleResource.php`, `UserResource.php`
  - `Auth/AuthController.php`, `Auth/VerificationController.php` (`signed:relative` + manual hash verification), `Auth/PasswordResetController.php`
  - `Profile/ProfileController.php`
  - `Admin/AdminUserController.php`
- **Automated Tests (`backend/tests/Feature/Api/V1/` & `backend/tests/Unit/Services/`):**
  - `Auth/AuthRegistrationAndLoginTest.php`
  - `Auth/EmailVerificationAndPasswordResetTest.php`
  - `Profile/ProfileManagementTest.php`
  - `Admin/AdminRbacManagementTest.php`
  - `Services/AuditLogServiceTest.php`

---

## 4. Rencana Eksekusi *Bottom-Up*

1. **Langkah 1 — Instalasi Paket & Konfigurasi Fondasi:**
   - Jalankan `composer require laravel/sanctum` di `backend/` lalu `php artisan vendor:publish --provider="Laravel\Sanctum\SanctumServiceProvider"`, `php artisan config:publish cors`, dan `php artisan vendor:publish --tag=scramble-config`.
   - Perbarui `.env`, `.env.example`, `config/app.php` (`frontend_url`), `config/sanctum.php` (`expiration`), `config/cors.php` (whitelist ketat `config('app.frontend_url')`, method & header eksplisit tanpa `*`), dan `config/scramble.php` (`info.description` & `contact`).
   - Jalankan migrasi pada `igrs` & verifikasi `igrs_test`.
2. **Langkah 2 — Update Model `User` & `AppServiceProvider`:**
   - Tambahkan `HasApiTokens` & `implements MustVerifyEmail` pada `User.php`.
   - Di `AppServiceProvider::boot()`: atur `RateLimiter` (`auth-public`, `auth-login`, `auth-reset` dengan normalisasi email lowercase+trim), callback `VerifyEmail::createUrlUsing` (dari `URL::temporarySignedRoute(..., absolute: false)`) & `ResetPassword::createUrlUsing` menuju `config('app.frontend_url')`, serta `Scramble::configure()` (`SecurityScheme::http('bearer')`).
3. **Langkah 3 — Middleware RBAC & `AuditLogService`:**
   - Bangun `EnsureUserIsActiveAndVerified` & `EnsureUserHasRole`, daftarkan alias `'active_verified'` dan `'role'` di `bootstrap/app.php`.
   - Bangun `AuditLogService::record(...)` dengan normalisasi `actor_role` deterministik lintas konteks HTTP/CLI.
4. **Langkah 4 — Domain Services & FormRequests:**
   - Buat 9 `FormRequest` tervalidasi ketat (password min 8 huruf+angka, `profile_picture` URL `http/https` opsional, `Rule::unique` mencakup *soft-deleted*, normalisasi `role_slugs` pada `prepareForValidation()`).
   - Buat `AuthService` (constant-time dummy bcrypt check, `DB::afterCommit()` email verification, unknown email -> `Log::warning`), `ProfileService`, dan `AdminUserRoleService` (`DB::transaction()` + `orderBy('id')->lockForUpdate()` target & admin aktif-terverifikasi + pencabutan token saat suspend).
5. **Langkah 5 — API Resources, Controllers, Routing & OpenAPI Export:**
   - Buat `RoleResource`, `UserResource`, dan 5 Controller ramping di `Api\V1\...` dengan docblock/type-hint + respons error `401/403/422` eksplisit untuk Scramble.
   - Daftarkan route (termasuk `signed:relative` pada `verify-email`) di `backend/routes/api.php` dan ekspor ulang `docs/api/openapi.json`.
6. **Langkah 6 — Verifikasi TDD, Pint & OpenAPI Contract Gate:**
   - Pada `/tdd`, tulis 5 berkas tes otomatis gagal (*Red*) mencakup seluruh *Business Invariants*, *concurrency/last-admin lock*, *signed:relative*, dan *Policy Matrix*.
   - Pada `/execute`, implementasikan kode hingga seluruh tes hijau (*Green*), lalu jalankan `pint --test`, `php artisan test`, `api_linter.py`, `api_scorecard.py --min-grade B`, dan `breaking_change_detector.py` terhadap baseline `main`.

---

## 5. Sisi Gelap & Biaya Laten (*Trade-Offs*)
- **Preservasi Query Parameter pada *Relative Signed Route* (`E1-S2b`):** Karena link verifikasi email mengarah ke Next.js (`FRONTEND_URL/verify-email`) lalu meneruskan `expires` & `signature` ke `GET /api/v1/auth/verify-email/{id}/{hash}`, integrasi frontend di `E1-S2b` wajib meneruskan nilai query tersebut secara utuh (`403` jika termodifikasi).
- **Risiko *XSS* pada Bearer Token & *External Avatar URL* (`E1-S2b`):** Token Bearer di browser mewajibkan proteksi XSS ketat di frontend, dan izin URL eksternal `profile_picture` (`D4-A`) memerlukan atribut `referrerPolicy="no-referrer"`, CSP `img-src`, dan komponen fallback gambar rusak pada `E1-S2b`.
- **Log Terpisah untuk Email Tidak Terdaftar (`D1-A`):** Percobaan login dengan email yang belum pernah terdaftar tidak muncul di tabel UI `audit_logs` Admin, melainkan tercatat di log aplikasi server (`storage/logs/laravel.log`).
- **Peringatan Gaya Penamaan OpenAPI (`D3-A`):** Mempertahankan `snake_case` pada payload Laravel membuat `api_linter.py` tetap memunculkan catatan ringan terkait gaya penamaan, namun menjaga zero-mapping antara JSON API, `FormRequest`, dan tabel database.
