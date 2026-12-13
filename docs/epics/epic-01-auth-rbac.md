---
epic_name: "Auth, Profil Akun & Multi-Role RBAC (E1-S2)"
created_at: "2026-12-12"
status: "COMPLETED"
milestone: "Epik 1: Fondasi Aplikasi, Auth/RBAC & Pengajuan Dasar"
---

# EPIK: Auth, Profil Akun & Multi-Role RBAC (`E1-S2`)

## 1. Latar Belakang & Nilai Bisnis
Platform IGRS membutuhkan fondasi autentikasi yang aman serta pemisahan hak akses tegas antar 5 peran manusia (`Guest`, `Player`, `Developer`, `Evaluator`, `Administrator`) dan aktor mesin (`System / AI Worker`) sesuai `FR-02`, `FR-03`, dan `RULE-05`. Karena fitur ini mencakup sisi REST API/keamanan backend (`Laravel Sanctum`, RBAC middleware, audit trail) sekaligus antarmuka pengguna (`Next.js` 6 halaman), eksekusinya dipecah agar setiap PR tetap atomik, teruji ketat, dan mengikuti alur *Contract-First* (`docs/api/openapi.json`).

## 2. Konsensus Arsitektur & Invariant Inti
- **Mekanisme Autentikasi:** *Laravel Sanctum Stateless Bearer API Token* (`Authorization: Bearer <token>`), `User` memakai `HasApiTokens` + `MustVerifyEmail`.
- **Aturan Bisnis Terkunci:**
  1. Login menolak akun `suspended` dan akun dengan `email_verified_at === null` (`403` + endpoint kirim ulang verifikasi); salah email/password merespons `401` seragam; `/forgot-password` & `/resend-verification` merespons `200` generik; penyaluran email dev memakai `MAIL_MAILER=log`/Mailtrap (*zero token/URL leak* di JSON response).
  2. Edit profil mengizinkan `full_name`, `profile_picture` *(URL tervalidasi nullable)*, dan ganti password (verifikasi password lama + cabut token lain); `username` dan `email` terkunci *read-only* di MVP.
  3. RBAC memeriksa status akun `active`, `hasVerifiedEmail()`, dan `roles` fresh dari MySQL. Admin memiliki *self-demotion lock*, *self-suspend lock*, *last-admin lock* (`lockForUpdate()`), serta pencabutan semua token saat user di-suspend.
  4. Seluruh aksi autentikasi dan mutasi role/status dicatat ke `audit_logs` via `AuditLogService`.

## 3. Master Checklist Pelaksanaan
- [x] **Fase 1 (`E1-S2a`):** Backend Sanctum Auth, Verifikasi Email, Reset Password, Profil API, Multi-Role RBAC & OpenAPI Contract (Target Modul: `backend/`, `docs/api/openapi.json`) — Status: Selesai (Issue #3)
- [x] **Fase 2 (`E1-S2b`):** Frontend Next.js Auth, Verifikasi Email, Reset Password & Profile UI (Target Modul: `frontend/`) — Status: Selesai (Issue #5)

## 4. Log Perjalanan, Utang Teknis, & Keputusan Penting
- **2026-12-12:** Split-Story disepakati di `/feature-spec E1-S2`: `E1-S2a` (Backend API & OpenAPI Contract) dieksekusi lebih dahulu agar `E1-S2b` (Frontend UI) langsung mengonsumsi kontrak `docs/api/openapi.json` nyata.
- **2026-12-12 (Catatan Handoff Antar-Fase):**
  - `E1-S2a` menggunakan `MAIL_MAILER=log` / Mailtrap dev sesuai *Non-Goals* `PRD.md`; saat rilis produksi kelak tinggal mengganti konfigurasi SMTP di `.env`.
  - Upload file avatar biner multipart ditunda ke pipeline penyimpanan file (`E1-S4`); di `E1-S2a` & `E1-S2b` `profile_picture` memakai string URL opsional atau avatar default.
  - Induk `E1-S2` di `ROADMAP.md` baru boleh dicentang `[x]` setelah **Fase 1 (`E1-S2a`)** dan **Fase 2 (`E1-S2b`)** keduanya berstatus `Selesai`.
- **2026-12-13 (Handoff Fase 1 `E1-S2a` — Issue #3 Lulus `/review`):**
  - Seluruh 13 endpoint Sanctum Auth, Verifikasi Email (`signed:relative`), Reset Password, Profil (`max:255` URL selaras `VARCHAR(255)`), dan RBAC Admin (`lockForUpdate()` actor + target + active admins) telah teruji (`39 passed`, `327 assertions`, Pint `passed`).
  - Kontrak `docs/api/openapi.json` telah sinkron (`201` register, query `expires` & `signature` wajib pada verify-email, respons error `401`/`403`/`404`, `api_linter.py` `95.5/100.0`, `0 Breaking Changes`).
  - Catatan untuk `E1-S2b`: Next.js wajib meneruskan `expires` & `signature` utuh ke endpoint verifikasi, menerapkan `referrerPolicy="no-referrer"` + avatar fallback untuk URL `profile_picture`, serta menangani error envelope `{message, code?, errors?}`.
- **2026-12-13 (`/feature-spec E1-S2b` — Issue #5 Diterbitkan):**
  - Mengunci arsitektur Next.js BFF `HttpOnly; SameSite=Lax` cookie (`igrs_auth_token`), codegen TypeScript `openapi-typescript`, validasi klien `zod`, sanitasi *anti-open-redirect* (`?redirect=`), serta render `<img referrerPolicy="no-referrer">` dengan validasi `http/https max:255`.
- **2026-12-14 (Handoff Fase 2 `E1-S2b` — Issue #5 Lulus `/review`, Epik `COMPLETED`):**
  - Seluruh 6 rute auth/profil + `/dashboard`, 11 BFF Route Handlers, dan cookie `HttpOnly` lolos `finish_lint.py` (`0 blocker/warn`), `tsc --noEmit`, `eslint`, `vitest` (`19 passed`), `next build`, serta Playwright E2E (`1280x680` & `375x667`, `2 passed`), termasuk perbaikan *Adversarial Review* (`brand-hover`, `font-mono`, guard IPv6 `fc`/`fd`, `TRUST_PROXY` opt-in, `429` safe `session-clear`, dan error alert `LogoutButton`).
  - Kedua fase (`E1-S2a` & `E1-S2b`) kini tuntas 100%, sehingga induk `E1-S2` di `ROADMAP.md` resmi disahkan `[x]` (`COMPLETED`). Siap berlanjut ke `E1-S3` (Pendaftaran & Verifikasi Developer).
