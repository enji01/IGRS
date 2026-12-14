---
epic_name: "Pendaftaran & Verifikasi Profil Developer (E1-S3)"
created_at: "2026-12-14"
status: "COMPLETED"
milestone: "Epik 1: Fondasi Aplikasi, Auth/RBAC & Pengajuan Dasar"
---

# EPIK: Pendaftaran & Verifikasi Profil Developer (`E1-S3`)

## 1. Latar Belakang & Nilai Bisnis
Sebelum pengguna dapat menekan *Submit* pengajuan klasifikasi game pada `E1-S4`, sistem IGRS mewajibkan akun `Player` yang aktif dan terverifikasi email untuk mendaftarkan profil studio developer dan memperoleh persetujuan `Administrator` (`FR-04`, `RULE-07`, `UJ-1`, `UJ-5`). Pemecahan *Split-Story Contract-First* menjaga kontrak REST API dan skema OpenAPI (`docs/api/openapi.json`) stabil terlebih dahulu sebelum antarmuka Next.js (`E1-S3b`) mengonsumsinya.

## 2. Konsensus Arsitektur & Invariant Inti
- **Siklus Status Pendaftaran:** `Belum Daftar` ➔ `Pending` (form terkunci sementara) ➔ `Verified` (`studio_name` & `country` terkunci *read-only*, kontak operasional tetap dapat diperbarui) atau `Rejected` (menampilkan `rejection_reason` wajib & dapat diedit lalu diajukan ulang ke `Pending`).
- **Kontrak Endpoint REST API (`E1-S3a`):** `GET/POST/PATCH /api/v1/developer/profile`, `GET /api/v1/admin/developers`, dan `PATCH /api/v1/admin/developers/{developerProfile}/verification`.
- **Invariant Keamanan & Data:**
  1. Zero spoofing server fields (`user_id`, `verification_status`, `verified_by`, `verified_at`, `rejection_reason`).
  2. `DB::transaction()` + `lockForUpdate()` mencegah pendaftaran ganda (`409`) dan persetujuan/penolakan bersamaan oleh Admin (`409`).
  3. Administrator dilarang memverifikasi profil studio miliknya sendiri (*Self-Verification Lock* `403`/`422`), dan akun berstatus `suspended` tidak dapat disetujui menjadi `verified`.
  4. Role `developer` diberikan secara non-destruktif (`syncWithoutDetaching`) hanya saat disetujui `verified`, bersama pencatatan `AuditLogService` di transaksi yang sama.

## 3. Master Checklist Pelaksanaan
- [x] **Fase 1 (`E1-S3a`):** Backend REST API Pendaftaran Profil Developer, Antrean Verifikasi Admin, Role Grant & OpenAPI Contract (Target Modul: `backend/`, `docs/api/openapi.json`) — Status: Selesai (Issue #7)
- [x] **Fase 2 (`E1-S3b`):** Frontend Next.js Pendaftaran Studio (`/developer/register`), Antrean Verifikasi Admin (`/admin/developers`), BFF Route Handlers & Codegen (Target Modul: `frontend/`) — Status: Selesai (Issue #9)

## 4. Log Perjalanan, Utang Teknis, & Keputusan Penting
- **2026-12-14:** Konsensus `/feature-spec E1-S3` menyepakati *Split-Story* (`E1-S3a` Backend API ➔ `E1-S3b` Frontend UI), skema *resubmission* `Rejected -> Pending`, kunci identitas inti saat `Verified`, pencabutan status pasca-verified tetap via `/admin/users` (bukan di antrean ini), serta pemblokiran *Self-Verification* Admin.
- **2026-12-14 (`/feature-spec E1-S3a` — Issue #7 Diterbitkan):** Tiket Level 3 Backend (`E1-S3a`) resmi diterbitkan sebagai Issue #7 dan ditautkan ke `ROADMAP.md` (`- [ ]`).
- **2026-12-14 (Handoff Fase 1 `E1-S3a` — Issue #7 Lulus `/review`, Menunggu Fase 2 `E1-S3b`):**
  - Seluruh 5 endpoint `/v1/developer/profile*` & `/v1/admin/developers*`, ordered dual-table `lockForUpdate()`, guard soft-delete (`409 DEVELOPER_PROFILE_ARCHIVED` & `409 TARGET_USER_NOT_FOUND`), *Self-Verification Lock* (`403`), *no-op* audit skip, dan `throttle:api-authenticated` telah teruji (`50 passed, 465 assertions`, Pint `passed`, `0` Breaking Changes OpenAPI, `verified_by` opsional di `DeveloperProfileResource`).
  - Catatan handoff untuk Fase 2 (`E1-S3b`): Jalankan `npm run generate:types` di `frontend/` agar tipe TypeScript selaras OpenAPI terbaru; tampilkan pesan jelas untuk `409 DEVELOPER_PROFILE_ARCHIVED`, `409 DEVELOPER_PROFILE_LOCKED`, & `rejection_reason` tanpa mengharapkan field `verifier` pada halaman `/developer/register`; dan kirim `verification_status=all` pada `/admin/developers` bila menampilkan tab riwayat. Induk `E1-S3` tetap `[ ]` hingga `E1-S3b` selesai.
- **2026-12-14 (`/feature-spec E1-S3b` — Issue #9 Diterbitkan):** Tiket Level 3 Frontend (`E1-S3b`) resmi diterbitkan sebagai Issue #9 dan ditautkan ke `ROADMAP.md` (`- [ ]`). Mengunci SSR `<Suspense>` Prefetch + RBAC Gate `403`, BFF `HttpOnly`, modal penolakan *conditional unmount*, sanitasi link `http`/`https`, dan disable preventif baris milik Admin sendiri.
- **2026-12-14 (Handoff Fase 2 `E1-S3b` — Issue #9 Lulus `/review`, Epik `E1-S3` `COMPLETED`):**
  - Seluruh antarmuka Next.js (`/developer/register`, `/admin/developers`, navigasi role-aware `lg:` header & `/dashboard`), 5 BFF endpoint (`/api/developer/profile` + `/api/admin/developers*` dengan mode cookie `"session_only"` & validasi `[id]`), sanitasi `website_url`, serta perbaikan penuh Adversarial Code Review (`deterministic key` remount, debounce lock, focus-trap modal, `401` login CTA, `account_status`/`verified_at`) terverifikasi lulus (`finish_lint.py CLEAN`, `tsc`, `eslint`, `Vitest 40/40`, `next build 26/26`, `Playwright E2E 4/4` lintas `1280x680` & `375x667`).
  - Catatan handoff untuk `E1-S4` (*3-Step Game Submission Wizard*): Pendaftaran & verifikasi studio (`E1-S3`) kini tuntas penuh (`ROADMAP.md` `E1-S3`, `E1-S3a`, & `E1-S3b` dicentang `[x]`); role `developer` di `/api/v1/auth/me` menjadi gerbang izin submit di backend & navigasi studio pada `E1-S4`.
