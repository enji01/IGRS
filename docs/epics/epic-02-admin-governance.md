---
epic_name: "Panel Admin Tata Kelola, Pengaturan IGRS, Audit Log & Soft Delete (E2-S5)"
created_at: "2026-12-14"
status: "COMPLETED"
milestone: "Epik 2: Mesin AI Async, Meja Kerja Evaluator & Tata Kelola Dapur"
---

# EPIK: Panel Admin Tata Kelola & Audit Log (`E2-S5`)

## 1. Latar Belakang & Nilai Bisnis
Administrator platform memerlukan pusat tata kelola terintegrasi guna mengawasi kesehatan ekosistem IGRS (`FR-03`, `FR-13`, `FR-18`): meninjau metrik pengajuan & verifikasi studio di `/admin`, mengelola multi-role serta penegakan *Soft Delete* pengguna di `/admin/users` (`RULE-11`), mengonfigurasi deskripsi kategori & indikator konten IGRS di `/admin/settings` tanpa melanggar 6 tingkat usia resmi `RULE-02`, serta mengaudit seluruh peristiwa sistem di `/admin/audit-logs` secara *append-only* (`RULE-12`).

## 2. Konsensus Arsitektur & Invariant Inti
- **Kepatuhan `RULE-02`:** 6 kategori usia IGRS (`SU`, `3+`, `7+`, `13+`, `15+`, `18+`) dikunci kode, `min_age`, `sort_order`, dan status aktifnya; Admin hanya dapat menyesuaikan `name` & `description`. Indikator konten dapat ditambah, diubah, dan di-toggle aktif/nonaktif dengan validasi kategori minimum.
- **Kepatuhan `RULE-11` (Soft Delete Enforcement):** Arsip akun pengguna wajib menggunakan `SoftDeletes` (`deleted_at`), mengunci row deterministik untuk memblokir `self-archive` dan arsip `last active verified admin`, serta mencabut token Sanctum target seketika.
- **Kepatuhan `RULE-12` (Immutable Audit Trail):** `GET /api/v1/admin/audit-logs` mendukung filter aman (`search`, `actor_type`, `action`, `date_from`, `date_to`, `per_page`) dengan sanitasi wildcard `LIKE`, eager loading `actor`, dan redaksi rekursif nilai sensitif.

## 3. Master Checklist Pelaksanaan
- [x] **Fase 1 (`E2-S5a`):** Backend Admin Governance Dashboard, System Settings IGRS (Categories & Indicators), Immutable Audit Logs Explorer, User Soft Delete / Restore Enforcement API + OpenAPI Contract (Target Modul: `backend/`, `docs/api/openapi.json`) — Status: Selesai (Issue #29)
- [x] **Fase 2 (`E2-S5b`):** Frontend Next.js Admin Panel (`/admin`, `/admin/users`, `/admin/settings`, `/admin/audit-logs`) + BFF Route Handlers + Playwright Verification (Target Modul: `frontend/`) — Status: Selesai (Issue #31)

## 4. Log Perjalanan, Utang Teknis, & Keputusan Penting
- **2026-12-14 (`/feature-spec E2-S5a` — Issue #29 Diterbitkan):** Epik dipecah Contract-First menjadi `E2-S5a` (Issue #29) dan `E2-S5b`. Mengunci lock 6 tingkat usia `RULE-02`, endpoint `DELETE/POST restore` pengguna via `lockUsersForAdminMutation`, redaksi `audit_logs`, dan metrik `/admin/dashboard`.
- **2026-12-14 (`/review E2-S5a` — Issue #29 PASS):** Terimplementasi penuh pada branch `feature/issue-29-backend-admin-governance-api` (`94/94` PHPUnit tests / `1.003` assertions, `Pint` pass, Scramble export 0 warnings, `0` breaking changes OpenAPI, API Linter `86.1/100.0`, Adversarial Code Review `PASS`). Siap lanjut ke **Fase 2 (`E2-S5b`)**.
- **2026-12-14 (`/feature-spec E2-S5b` — Issue #31 Diterbitkan):** Memulai Fase 2 Frontend Admin Governance (`/admin`, `/admin/users`, `/admin/settings`, `/admin/audit-logs`, & BFF Layer).
- **2026-12-16 (`/review E2-S5b` — Issue #31 PASS):** Selesai & lulus seluruh gerbang kualitas pada branch `feature/issue-31-frontend-admin-governance-ui` (`tsc --noEmit` 0 errors, ESLint 0 errors, Vitest 24/24 files / 89/89 tests, `next build` 49/49 pages, `finish_lint.py` 0 blocker/high, Playwright E2E 4/4 `desktop-1280x680` & `mobile-375x667`, serta Adversarial Code Review dengan perbaikan `SuspendUserModal` alasan wajib `reason`, `Boolean(deleted_at)`, field error extraction di `AdminAuditLogsPanel`, dan `feedbackRef` focus management). Epik `E2-S5` resmi `COMPLETED`.
