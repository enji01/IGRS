# [TECH SPEC] [FEAT] Issue #5: Frontend Next.js Auth, Verifikasi Email, Reset Password, Profile UI & BFF Session Layer
- **Target GitHub Issue:** #5
- **Branch Terkait:** `feature/issue-5-frontend-auth-profile-ui`
- **Traceability (`PRD.md`):** `[Covers: FR-02, RULE-05, RULE-07, RULE-18]` & `DESIGN.md`
- **Prasasti Epik:** `docs/epics/epic-01-auth-rbac.md` (Fase 2: `E1-S2b` — menutup induk `E1-S2` bersama `E1-S2a` Issue #3)
- **Arsip Permanen:** `docs/specs/issue-05-feat-frontend-auth-profile-ui.md`
- **Status Spec:** 🟢 `CLEAN` *(Adversarial Plan Review 3-Lensa selesai; seluruh 10 perbaikan deterministik & 4 keputusan `D1-A, D2-A, D3-B, D4-A` dikunci bersama Developer)*

---

## 1. Ringkasan Konsensus & Tujuan Teknis
Tiket Fase 2 (`E1-S2b`) ini membangun antarmuka web Next.js App Router (`16.5.1`) beserta lapisan sesi *Backend-for-Frontend* (BFF) yang terhubung ke kontrak `docs/api/openapi.json` hasil `E1-S2a` (Issue #3) untuk **registrasi**, **verifikasi email callback**, **login/logout**, **lupa & reset password**, **manajemen profil akun**, dan **shell `/dashboard` awal**.

### Keputusan Arsitektur Terkunci (`/design-review #5` + `/plan #5` Adversarial Gate)
1. **BFF `HttpOnly` Cookie Proxy, CSRF Origin Guard & Cache Headers (`D2-A`, `D4-A`, `[#2]`, `[#5]`):**
   - Route Handler `POST /api/auth/login` menyuntikkan `device_name: 'igrs-web-bff'` ke Laravel `/api/v1/auth/login`, menyimpan token Sanctum ke cookie **`igrs_auth_token`** (`HttpOnly; SameSite=Lax; Path=/; Max-Age=604800`, dengan flag `Secure` dideteksi via `isHttpsRequest(request)` mengecek `x-forwarded-proto === 'https'` atau `request.nextUrl.protocol === 'https:'` agar `next start` di HTTP lokal E2E tetap berfungsi), lalu **membuang token** sebelum mengembalikan `{message, data: {user}}`.
   - `POST /api/auth/logout` bersifat **idempoten `200`** (selalu menghapus cookie `igrs_auth_token` walau cookie kosong atau upstream mengembalikan `401`/error).
   - Seluruh handler mutasi (`POST`/`PATCH`/`PUT`) wajib memverifikasi header `Origin` (atau fallback `Referer`) cocok dengan `Host`, mewajibkan `Content-Type: application/json` untuk request ber-body, serta menangkap JSON korup menjadi `400`.
   - Seluruh respons `/api/auth/*` dan `/api/profile*` (termasuk `GET /api/auth/me` dan `GET /api/auth/session-clear`) wajib menyertakan `Cache-Control: no-store, no-cache, must-revalidate, private`, `Pragma: no-cache`, dan `Vary: Cookie`.
2. **Next.js 16 `cacheComponents: true` & Proof-Based `session-clear` (`D1-A`, `[#7]`, `[#14]`):**
   - Pertahankan `cacheComponents: true` & `partialPrefetching: true` di `frontend/next.config.ts`. Bungkus seluruh komponen server pembaca `cookies()` (`SiteHeaderSession`, `/dashboard`, `/profile`, `/login`) **serta** pembaca `searchParams` / `useSearchParams()` (`/login`, `/verify-email`, `/reset-password`) di dalam `<Suspense fallback={<Skeleton />}>`.
   - Panggil `router.refresh()` setelah login, logout, dan edit profil agar App Shell tersinkron bersih; di `/login`, token invalid (`401`/`403`) diperlakukan sebagai logged-out langsung (jangan redirect kembali ke `session-clear?redirect=/login`).
   - Route Handler `GET /api/auth/session-clear` memanggil `GET /api/v1/auth/me` terlebih dahulu (`D1-A`): hanya menghapus cookie bila cookie absen/malformed atau Laravel membalas `401`/`403` (bila `200` valid, biarkan cookie utuh dan redirect ke `/dashboard` sehingga kebal terhadap *forced-logout* CSRF/prefetch).
   - `sanitizeRedirectPath()` menolak `\`, karakter whitespace/kontrol, `%2f`/`%5c` (pre/post decode), memvalidasi lewat `new URL(candidate, 'https://igrs.local')` (`origin` wajib cocok, `raw.startsWith('/') && !raw.startsWith('//')`), dan memblokir prefix `/api/`, `/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`.
   - `/verify-email` dan `/reset-password` tetap dapat diakses walaupun pengguna sedang memiliki sesi login aktif.
3. **Resilient `laravel-client.ts`, `verify-email` Guard, & OpenAPI Typegen (`D2-A`, `[#4]`, `[#6]`, `[#13]`):**
   - `frontend/.env.example` distandarkan memakai `LARAVEL_API_URL=http://localhost:8000` (origin-only, menghapus `NEXT_PUBLIC_API_BASE_URL` yang usang) dengan helper `buildUpstreamUrl()` yang menormalisasi trailing `/api`.
   - `laravel-client.ts` wajib mengirim `Accept: application/json`, memasang `AbortSignal.timeout(10_000)`, mem-parse JSON secara aman (`try/catch` + `content-type`), menormalisasi upstream `>= 500`/network error ke `502`/`504` `{message}` generik tanpa bocoran *stack trace*, dan meneruskan status `429` + `Retry-After` pada semua rute ber-throttle (termasuk `login` dan `verify-email`).
   - `GET /api/auth/verify-email` memvalidasi `id` (`/^\d+$/`), `hash` (`/^[a-f0-9]{40}$/i`), `expires` (`/^\d+$/`), dan `signature` non-kosong via `zod` sebelum membentuk URL upstream dan meneruskan **hanya** query `expires` & `signature`. `VerifyEmailClient` memakai `useRef` guard keyed by query string agar StrictMode tidak memanggil endpoint 2×.
   - Generate tipe TS dari `docs/api/openapi.json` (`openapi-typescript` ➔ `src/types/openapi.d.ts`), tangani optionality `user.roles ?? []` & `user.developer_profile ?? null`, tampilkan `errors.token` di `ResetPasswordForm`, dan samakan aturan `zod` (`alpha_dash` username, password min 8 huruf+angka).
4. **Shell Visual `DESIGN.md`, Tailwind v4, Guard Avatar (`D3-B`), & Tooling (`[#8]`, `[#11]`, `[#12]`):**
   - Lengkapi `globals.css` `@theme inline` dengan `--color-state-*-bg`, `--shadow-card`, `--shadow-overlay`, radius tokens, dan `--color-brand-primary`.
   - `SiteHeader` global + `MobileMenuToggle` (menutup pada perubahan `usePathname()` dan `Escape`, conditional unmount) + `page.tsx` *IGRS Portal Landing Light-Only* memakai stack font CSS `design-tokens.css`.
   - `sanitizeAvatarUrl()` hanya mengizinkan `http:`/`https:`, maks `255` karakter, menolak *userinfo* (`user:pass@`), karakter kontrol, dan **seluruh** host privat/loopback/metadata (`localhost`, `127.0.0.0/8`, `169.254.169.254`, RFC1918, `::1`) di semua environment (`D3-B`). `<AvatarBadge>` memakai `<img>` + anotasi eslint terjelaskan + `referrerPolicy="no-referrer"` + fallback inisial.
   - Pada `ProfileDetailsForm`, string kosong `""` pada input avatar dinormalisasi menjadi `null` dan dikirim eksplisit sebagai `{profile_picture: null}` (`[#8]`).

---

## 🎨 Kontrak Antarmuka (Input Wajib untuk `/prototype` & Visual Contract Gate)

1. **Daftar Field Data yang Sah Tampil:**
   - **`/register`:** `full_name`, `username` (`alpha_dash`), `email`, `password`, `password_confirmation` (role dikunci `player` di backend).
   - **`/login`:** `email`, `password`, `?redirect=` ter-sanitasi, pesan alasan sesi (`?reason=`), serta tombol cepat *Kirim Ulang Link Verifikasi* saat `403 EMAIL_NOT_VERIFIED`.
   - **`/verify-email`:** Parameter query `id`, `hash`, `expires`, `signature`, status verifikasi (`loading`, `verified`, `error`), plus form ringkas kirim ulang verifikasi.
   - **`/forgot-password` & `/reset-password`:** `email` (`/forgot-password`), serta `token`, `email`, `password`, `password_confirmation`, plus banner error `errors.token` (`/reset-password`).
   - **`/dashboard` (Shell) & `/profile`:** `full_name` *(editable)*, `profile_picture` URL *(editable opsional `http/https max:255`, kosong ➔ `null`)*, `username` *(read-only)*, `email` *(read-only)*, `account_status` badge, `email_verified_at` (`tabular-nums`), daftar lencana `roles` (`admin` ➔ `Administrator`, dst.), ringkasan `developer_profile` (opsional), serta form terpisah ubah password (`current_password`, `password`, `password_confirmation`).
2. **Daftar Tombol Aksi & Endpoint BFF Tujuan:**
   - **Daftar Akun (`/register`)** ➔ `POST /api/auth/register`
   - **Masuk (`/login`)** ➔ `POST /api/auth/login` ➔ `router.refresh()` + redirect path aman (`/dashboard`)
   - **Kirim Ulang Link Verifikasi (`/login` banner / `/verify-email`)** ➔ `POST /api/auth/resend-verification`
   - **Kirim Link Reset Password (`/forgot-password`)** ➔ `POST /api/auth/forgot-password`
   - **Simpan Password Baru (`/reset-password`)** ➔ `POST /api/auth/reset-password`
   - **Simpan Perubahan Profil (`/profile`)** ➔ `PATCH /api/profile` ➔ `router.refresh()`
   - **Ubah Password (`/profile`)** ➔ `PUT /api/profile/password`
   - **Keluar / Logout (`SiteHeader` & `/dashboard`)** ➔ `POST /api/auth/logout` ➔ `router.refresh()` + redirect `/login`
3. **Spesifikasi 5 State Wajib (`DESIGN.md`):**
   - **Default:** Formulir *Light-Only* (`#FFFFFF` di atas kanvas `#F8FAFC`), teks `>= 14px`, tombol primer `--brand-primary` (`#1E3A8A`) tinggi `>= 40px` desktop / `>= 44px` mobile.
   - **Loading:** Tombol aksi `disabled` + indikator proses; `<Suspense>` skeleton berdimensi tetap di `SiteHeaderSession`, `/dashboard`, `/profile`, & wrapper `searchParams`.
   - **Empty:** State instruksi cek email sesudah registrasi/reset; fallback inisial `<AvatarBadge>` saat `profile_picture === null`; kartu kosong terarah di `/dashboard`.
   - **Error:** Alert banner kontras tinggi (`bg-state-danger-bg` / `bg-state-warning-bg`), error validasi inline per-field (`aria-describedby`), error `errors.token` terlihat jelas di `/reset-password`, banner khusus `EMAIL_NOT_VERIFIED` + aksi *Resend*, informasi `429 Retry-After`, serta fallback `onError` avatar.
   - **Focus / Disabled:** Ring fokus `focus-visible:outline-2 focus-visible:outline-offset-2`, seluruh input punya `<label htmlFor>` eksplisit, `aria-live="polite"` untuk status asinkron, dan kontrol *disabled* saat submit berjalan.
4. **Visual Scope Lock:**
   - DILARANG menambah tab/halaman pengajuan profil Developer (`/developer/register` ➔ `E1-S3`), daftar aktivitas/notifikasi lengkap (`/dashboard` penuh ➔ `E2-S4`/`E3`), manajemen user Admin (`/admin/users` ➔ `E2-S5`), upload file biner avatar (`E1-S4`), maupun *dark mode* toggle.

---

## 2. Kontrak Integrasi BFF Next.js (`frontend/src/app/api/`)

| Method & Route BFF Next.js | Upstream Endpoint Laravel (`docs/api/openapi.json`) | Perilaku Cookie, Cache (`no-store`) & Keamanan |
| :--- | :--- | :--- |
| `POST /api/auth/register` | `POST /api/v1/auth/register` | Guard `Origin/Host` + JSON; forward body tervalidasi `zod`; teruskan `201` / `422` / `429`. |
| `POST /api/auth/login` | `POST /api/v1/auth/login` | Guard `Origin/Host` + JSON; kirim `device_name: 'igrs-web-bff'`; simpan `data.token` ke cookie `HttpOnly` `igrs_auth_token` (`Secure` via `isHttpsRequest`); kembalikan `200 {message, data: {user}}` **tanpa token**; teruskan `401` / `403` / `422` / `429`. |
| `GET /api/auth/verify-email` | `GET /api/v1/auth/verify-email/{id}/{hash}?expires=...&signature=...` | Validasi regex `id`/`hash`/`expires` + non-empty `signature`; teruskan **hanya** `expires` & `signature` utuh; kembalikan `200` / `403` / `404` / `429`. |
| `POST /api/auth/resend-verification` | `POST /api/v1/auth/email/verification-notification` | Guard `Origin/Host` + JSON; kembalikan `200` generik / `422` / `429`. |
| `POST /api/auth/forgot-password` | `POST /api/v1/auth/forgot-password` | Guard `Origin/Host` + JSON; kembalikan `200` generik / `422` / `429`. |
| `POST /api/auth/reset-password` | `POST /api/v1/auth/reset-password` | Guard `Origin/Host` + JSON; kembalikan `200` / `403` / `422` / `429`. |
| `POST /api/auth/logout` | `POST /api/v1/auth/logout` *(Bearer)* | Guard `Origin/Host`; revoke upstream (best-effort) + hapus cookie; selalu idempoten `200`. |
| `GET /api/auth/me` | `GET /api/v1/auth/me` *(Bearer)* | Kembalikan `200 {message, data: user}`; jika `401`/`403` hapus cookie `igrs_auth_token` (`Cache-Control: no-store`). |
| `GET /api/auth/session-clear` | `GET /api/v1/auth/me` *(Proof check — `D1-A`)* | Cek `/me`: hanya hapus cookie jika token absen/malformed atau `401`/`403`, sanitasi `redirect`, lalu `307` ke `/login`; jika `200` valid, biarkan cookie utuh & redirect `/dashboard`. |
| `PATCH /api/profile` | `PATCH /api/v1/profile` *(Bearer)* | Guard `Origin/Host` + JSON; kirim `full_name` & `profile_picture` (`string \| null` saat dikosongkan); kembalikan `200` / `422` (hapus cookie bila `401`/`403`). |
| `PUT /api/profile/password` | `PUT /api/v1/profile/password` *(Bearer)* | Guard `Origin/Host` + JSON; teruskan `current_password`, `password`, `password_confirmation`; kembalikan `200` / `422` (hapus cookie bila `401`/`403`). |

---

## 3. Peta Berkas Terdampak (*Blast Radius*)

### A. Berkas Eksisting yang Dimodifikasi
- `frontend/package.json` & `frontend/package-lock.json` — Tambah `zod`, `lucide-react`, `openapi-typescript`, `vitest`, `@vitejs/plugin-react`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`, `vite-tsconfig-paths`, `@types/node@^24`, dan `@playwright/test` + skrip `test`, `test:e2e`, `generate:types`.
- `frontend/.env.example` — Set `LARAVEL_API_URL=http://localhost:8000` (hapus `NEXT_PUBLIC_API_BASE_URL` yang usang).
- `frontend/eslint.config.mjs` & `frontend/tsconfig.json` — Abaikan `playwright-report/**`, `test-results/**`, `coverage/**` di ESLint; gunakan explicit imports Vitest cleanly.
- `frontend/src/app/layout.tsx` — Pasang `SiteHeader` permanen di atas konten utama (`main`) dengan `<Suspense>` pada slot sesi.
- `frontend/src/app/globals.css` — Daftarkan semua token `--color-state-*-bg`, `--color-brand-primary`, `--shadow-card`, `--shadow-overlay`, & radius ke `@theme inline` + focus ring.
- `frontend/src/app/page.tsx` — Ganti template bawaan `dark:*` dengan *IGRS Portal Landing Light-Only*.

### B. Berkas Baru yang Dibuat
- **Konfigurasi & Tipe:** `frontend/vitest.config.ts` (memakai `vite-tsconfig-paths`), `frontend/playwright.config.ts` (menjalankan `mock-laravel-server.ts` port `127.0.0.1:4010` + `next build && next start` dengan `LARAVEL_API_URL=http://127.0.0.1:4010`), `frontend/src/types/openapi.d.ts`, `frontend/.env.local` *(gitignored lokal dev)*.
- **Helpers & Validators (`frontend/src/lib/`):**
  - `auth-cookie.ts`, `bff-security.ts` (`Origin/Host` CSRF + JSON parser + `no-store` helper), `laravel-client.ts` (10s timeout + `Accept: application/json` + sanitasi `5xx` + `429`), `redirect.ts`, `avatar-url.ts` (`D3-B`), `session.ts`, `validators/auth.ts`.
- **BFF Route Handlers (`frontend/src/app/api/`):**
  - `auth/register/route.ts`, `auth/login/route.ts`, `auth/verify-email/route.ts`, `auth/resend-verification/route.ts`, `auth/forgot-password/route.ts`, `auth/reset-password/route.ts`, `auth/logout/route.ts`, `auth/me/route.ts`, `auth/session-clear/route.ts`, `profile/route.ts`, `profile/password/route.ts`.
- **Komponen UI (`frontend/src/components/`):**
  - `layout/SiteHeader.tsx`, `layout/SiteHeaderSession.tsx`, `layout/MobileMenuToggle.tsx` *(conditional unmount + reset pathname/Escape)*, `layout/LogoutButton.tsx`
  - `ui/AvatarBadge.tsx` (`<img>` dengan komentar lint eksplisit + `referrerPolicy="no-referrer"`), `ui/FormAlert.tsx`, `ui/RoleBadge.tsx`
  - `auth/LoginForm.tsx`, `auth/RegisterForm.tsx`, `auth/VerifyEmailClient.tsx` (`useRef` deduplikasi), `auth/ForgotPasswordForm.tsx`, `auth/ResetPasswordForm.tsx`
  - `profile/ProfileDetailsForm.tsx`, `profile/UpdatePasswordForm.tsx`
- **Halaman App Router (`frontend/src/app/`):**
  - `(auth)/login/page.tsx`, `(auth)/register/page.tsx`, `(auth)/verify-email/page.tsx`, `(auth)/forgot-password/page.tsx`, `(auth)/reset-password/page.tsx` *(seluruh pembaca `searchParams`/`cookies()` terbungkus `<Suspense>`)*
  - `(protected)/dashboard/page.tsx`, `(protected)/profile/page.tsx` *(terbungkus `<Suspense>`)*
- **Automated Tests (`frontend/tests/` & `frontend/e2e/`):**
  - `tests/unit/security-helpers.test.ts` *(anti-open-redirect bypasses, avatar URL `D3-B`, `zod` parity)*
  - `tests/unit/bff-routes.test.ts` *(cookie `HttpOnly`/`Secure`, `no-store`, `Origin` guard, `session-clear` proof check `D1-A`, `429`/`5xx`, idempotent logout)*
  - `tests/unit/auth-forms.test.tsx` *(Login/Verify/Resend/Register/Reset UI states + StrictMode double-mount)*
  - `tests/unit/profile-forms.test.tsx` *(Profile `read-only` invariants, `"" -> null` clear avatar, error fallback, password rotation)*
  - `e2e/mock-laravel-server.ts` & `e2e/auth-flow.spec.ts` *(Playwright E2E melawan `next start` + locator `<Activity>` aman di `1280x680` & `375x667`)*

---

## 4. Rencana Eksekusi *Bottom-Up*

1. **Langkah 1 — Instalasi Dependensi & Generate OpenAPI Types:**
   - Pasang runtime & testing dependencies di `frontend/` (`BypassSandbox: true` untuk `npm.cmd install`), konfigurasi `vitest.config.ts` (`vite-tsconfig-paths`), `playwright.config.ts` (dual `webServer` mock `4010` + `next start`), perbarui `.env.example`, `eslint.config.mjs`, dan generate `src/types/openapi.d.ts` dari `../docs/api/openapi.json`.
2. **Langkah 2 — Lapisan Helpers Keamanan, Validasi `zod`, & Klien Server Laravel:**
   - Implementasikan `redirect.ts`, `avatar-url.ts` (`D3-B`), `validators/auth.ts`, `auth-cookie.ts` (`isHttpsRequest`), `bff-security.ts` (`Origin`/`no-store`), `laravel-client.ts` (`10s` timeout + `5xx` safe + `429`), dan `session.ts`.
3. **Langkah 3 — BFF Route Handlers (`src/app/api/`):**
   - Bangun seluruh 11 Route Handler BFF (`/api/auth/*`, `/api/profile*`) termasuk `GET /api/auth/session-clear` (`D1-A`) & idempoten logout (`D4-A`).
4. **Langkah 4 — Komponen UI Atomik & App Shell (`DESIGN.md` Light-Only):**
   - Lengkapi `@theme inline` di `globals.css`; bangun `AvatarBadge`, `RoleBadge`, `FormAlert`, `LogoutButton`, `SiteHeader` + `SiteHeaderSession` + `MobileMenuToggle`, lalu perbarui `layout.tsx` dan `page.tsx`.
5. **Langkah 5 — 6 Halaman Auth/Profile + `/dashboard` Shell (dengan `<Suspense>`):**
   - Implementasikan halaman `(auth)/*` dan `(protected)/*` lengkap dengan 5 *mandatory states*, `<Suspense>` untuk `cookies()`/`searchParams`, `router.refresh()`, preservasi query `verify-email`, tombol cepat *Resend Verification*, serta `"" -> null` clear avatar.
6. **Langkah 6 — Verifikasi Lengkap (`tsc`, `eslint`, `next build`, `Vitest`, & `Playwright`):**
   - Pada `/tdd`, tulis unit/component tests + Playwright E2E/Visual spec (*Red*).
   - Pada `/execute`, jalankan implementasi hingga hijau (*Green*), lalu verifikasi `npx tsc --noEmit`, `npm run lint` (0 errors, 0 warnings), `npm run build`, `npm test`, dan Playwright `1280x680` & `375x667`.

---

## 5. Sisi Gelap & Biaya Laten (*Trade-Offs*)
- **Penambahan Hop Proxy Next.js & Dependensi Test (`Vitest`/`Playwright`):** Lapisan BFF menambah 1 hop server lokal untuk keamanan cookie `HttpOnly` dan memasang runner test UI di `frontend/node_modules`; pada `E1-S4` nanti upload video besar wajib memakai jalur terotorisasi langsung (tidak melalui body BFF JSON).
- **Kewajiban `<Suspense>` Berkelanjutan (`cacheComponents: true`):** Seluruh rute terproteksi dan pembaca `searchParams` di Epik 1–3 (`E1-S3`, `E1-S4`, `E2-*`) wajib mengikuti pola `<Suspense>` agar `next build` selalu lolos.
- **Konsekuensi Ketat `D1-A` & `D3-B`:** `session-clear` memanggil `/api/v1/auth/me` dulu sebelum menghapus cookie (+1 roundtrip saat sesi invalid), dan `sanitizeAvatarUrl()` menolak URL avatar `localhost`/`127.0.0.1` di semua environment (sehingga Playwright E2E memakai mock intercept `https://cdn.example.com/**` untuk skenario gambar termuat).
