---
epic_name: "Alur Revision Required, Game Version Management & Release Visibility (E2-S3)"
created_at: "2026-12-14"
status: "COMPLETED"
milestone: "Epik 2: Mesin AI Async, Meja Kerja Evaluator & Tata Kelola Dapur"
---

# EPIK: Alur `Revision Required`, *Game Version Management* & Kontrol Tayang (`E2-S3`)

## 1. Latar Belakang & Nilai Bisnis
Setelah Evaluator menetapkan keputusan (`Approved`, `Revision Required`, atau `Rejected`) pada `E2-S2`, Developer membutuhkan alur perbaikan terstruktur saat diminta revisi (`FR-10`), kemampuan menerbitkan versi baru (`v1.0 -> v2.0`) dengan pemisahan `Minor Patch` vs `Content Update` (`FR-11`, `RULE-08`), serta kontrol publikasi `Unreleased` vs `Released` (`RULE-03`) yang menjaga `v1.0` tetap tayang aman selama `v2.0` masih dalam peninjauan. Pemecahan *Contract-First* menjadi `E2-S3a` (Backend API & OpenAPI) dan `E2-S3b` (Frontend Next.js) memastikan seluruh aturan *state machine*, kloning aset aman, dan kontrak API tervalidasi penuh sebelum antarmuka dibangun.

## 2. Konsensus Arsitektur & Invariant Inti
- **Immutability Attempt Revisi (`parent_submission_id` & `attempt_number + 1`):** Revisi pada status `revision_required` tidak menimpa baris `submissions` lama; sistem membuat baris `Submission` baru (`status = draft`) beserta salinan aset privat (`PrivateAssetStorageService`) dan deklarasi konten sehingga riwayat `ai_results`, `evaluations`, dan `rating_decisions` tetap abadi (`RULE-11`, `RULE-12`).
- **Pemisahan `Minor Patch` vs `Content Update` (`RULE-08`):** `MinorPatch` mewajibkan game sudah memiliki versi `Approved` (`is_published_version = true`) dan melakukan *fast-track* `Submitted -> Validation -> WaitingForReview` tanpa memanggil AI Worker Python, sementara `ContentUpdate` wajib melewati siklus penuh `AnalyzeSubmissionJob`.
- **Stabilitas Tayang `RULE-03`:** `release_status = released` hanya diizinkan setelah game memiliki `official_age_category_id` dan versi `is_published_version = true`. Pembuatan `v2.0` selalu lahir sebagai `is_published_version = false` sehingga versi sebelumnya tetap menjadi versi resmi publik sampai Evaluator menyetujui `v2.0`.

## 3. Master Checklist Pelaksanaan
- [x] **Fase 1 (`E2-S3a`):** Backend Revision Resubmission, Game Version Management (`Minor Patch` vs `Content Update`), Release Visibility Toggle (`Unreleased` <-> `Released`), Game Detail Versions API & OpenAPI Contract (Target Modul: `backend/`, `docs/api/openapi.json`) — Status: Selesai (Issue #21)
- [x] **Fase 2 (`E2-S3b`):** Frontend Next.js Revision Resubmission Flow, Game Versions Management, Release Toggle & BFF Layer (Target Modul: `frontend/`) — Status: Selesai (Issue #23)

## 4. Log Perjalanan, Utang Teknis, & Keputusan Penting
- **2026-12-14 (`/feature-spec E2-S3a` — Issue #21 Diterbitkan):** Epik dipecah Contract-First menjadi `E2-S3a` (Issue #21) dan `E2-S3b`. Mengunci arsitektur *append-only attempt* (`parent_submission_id` + salinan aset privat), *fast-track* `MinorPatch` via transisi `Validation -> WaitingForReview`, serta penjagaan ganda non-terminal aktif saat membuat revisi atau versi baru.
- **2026-12-14 (`/review` `E2-S3a` — Issue #21 Lulus QA):** Seluruh 4 endpoint baru (`GET /developer/games/{game}`, `POST /developer/games/{game}/versions`, `PATCH /developer/games/{game}/release-status`, `POST /developer/submissions/{submission}/revisions`), konsolidasi hierarki lock top-down `Game -> GameVersion -> Submission` pada `GameSubmissionService` & `EvaluatorReviewService`, *fast-track* `MinorPatch` (`RULE-08`), freeze `title`/`slug` pasca-publikasi (`RULE-03`), `copyToSubmission` dengan rollback storage cleanup, serta `docs/api/openapi.json` (`0 Breaking Changes`, `+10` enhancements) lulus **85/85 tes PHPUnit** (`850 assertions`), Pint, dan Adversarial Code Review (`PASS`); siap dilanjutkan ke **Fase 2 (`E2-S3b`) Frontend Next.js Version Management, Revision Flow & Release Toggle UI**.
- **2026-12-14 (`/review` `E2-S3b` — Issue #23 Lulus QA & Epik `E2-S3` Selesai):** Halaman `/developer/games/[id]/versions`, `GameVersionManagerPanel` (kontrol tayang `Unreleased` vs `Released`, pembuatan versi `Minor Patch` vs `Content Update`, histori keputusan Evaluator & `Buat Draft Perbaikan`), tombol revisi & info `Minor Patch` di `SubmissionWizardShell`, kunci `Judul Game` read-only `RULE-03` di `WizardStepMetadata`, tautan cepat di `DeveloperGameCard`, dan 4 BFF Route Handlers lolos `finish_lint.py` (`105 files CLEAN`), `vitest` (`19 files, 72 passed`), `eslint` (`0` errors), `tsc --noEmit`, `next build` (`35 routes`), Playwright E2E (`10/10 passed` pada desktop & mobile), dan Adversarial Code Review (`PASS`: 0 Critical, 0 High, 0 Warning). Epik `E2-S3` selesai 100%.
