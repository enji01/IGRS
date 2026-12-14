---
epic_name: "Sistem Notifikasi In-App Lintas Peran & Developer Submission Tracker (E2-S4)"
created_at: "2026-12-14"
status: "COMPLETED"
milestone: "Epik 2: Mesin AI Async, Meja Kerja Evaluator & Tata Kelola Dapur"
---

# EPIK: Sistem Notifikasi *In-App* & *Submission Tracker* Developer (`E2-S4`)

## 1. Latar Belakang & Nilai Bisnis
Untuk menutup siklus komunikasi lintas aktor (`Developer`, `Evaluator`, `Administrator`, `Player`, `System / AI Worker`), pengguna memerlukan pusat notifikasi *in-app* terpusat saat peristiwa penting terjadi (`AI Pre-Rating selesai/gagal`, `Minor Patch siap evaluasi`, `Permintaan Revisi`, `Keputusan Resmi Terbit`, `Verifikasi Studio`, serta hook siap pakai untuk `Laporan Komunitas` Epik 3) (`FR-12`). Selain itu, `Developer` membutuhkan halaman **Submission Tracker & AI Result** (`/developer/submissions/[id]`) serta **Developer Studio Hub** (`/developer`) untuk memantau progres pengajuan, hasil *AI Pre-Rating* internal (`RULE-01`), *audit timeline*, dan catatan keputusan Evaluator secara transparan (`FR-10`).

## 2. Konsensus Arsitektur & Invariant Inti
- **Tabel Relasional `in_app_notifications`:** Integer ID, `user_id` FK (`users.id`), `event_type`, `title`, `body`, `action_url` (path relatif tersanitasi), `metadata` JSON, `read_at` timestamp nullable, dan indeks komposit `['user_id', 'read_at', 'created_at']`.
- **Atomik & Anti-COI Notification Dispatch:** Notifikasi dicatat oleh `InAppNotificationService` di dalam `DB::transaction()` transisi domain (`AiPreRatingService`, `EvaluatorReviewService`, `GameSubmissionService`, `DeveloperVerificationService`) dan wajib mengecualikan Evaluator berkonflik kepentingan (`submitted_by` / `developer_profile_id`).
- **Pemisahan `RULE-01` & Isolasi Kepemilikan:** `DeveloperSubmissionTrackerResource` memisahkan tegas blok `ai_result` (internal non-resmi) dari `decision_history`, dan `NotificationPolicy` memblokir akses lintas pengguna (`403 NOTIFICATION_ACCESS_FORBIDDEN`).

## 3. Master Checklist Pelaksanaan
- [x] **Fase 1 (`E2-S4a`):** Backend `in_app_notifications` Schema, `InAppNotificationService` + Cross-Role Event Hooks, Notification REST API, Developer Submission Tracker & Studio Dashboard API + OpenAPI Contract (Target Modul: `backend/`, `docs/api/openapi.json`) — Status: Selesai (Issue #25)
- [x] **Fase 2 (`E2-S4b`):** Frontend Next.js In-App Notification Center, Developer Studio Hub (`/developer`), Submission Tracker & AI Result (`/developer/submissions/[id]`) + BFF Layer (Target Modul: `frontend/`) — Status: Selesai (Issue #27)

## 4. Log Perjalanan, Utang Teknis, & Keputusan Penting
- **2026-12-14 (`/feature-spec E2-S4a` — Issue #25 Diterbitkan):** Epik dipecah Contract-First menjadi `E2-S4a` (Issue #25) dan `E2-S4b`. Mengunci tabel integer-key `in_app_notifications`, isolasi `NotificationPolicy`, hook atomik pada 4 service domain + helper `notifyRoles` siap pakai untuk laporan komunitas `E3-S3`, serta endpoint `/developer/submissions/{id}/tracker` dan `/developer/dashboard`.
- **2026-12-14 (`/review E2-S4a` — Issue #25 PASS):** Terimplementasi penuh pada branch `feature/issue-25-backend-notifications-tracker-api` (`89/89` PHPUnit tests / `926` assertions, `Pint` pass, Scramble export 0 warnings, `0` breaking changes OpenAPI). Temuan Adversarial Review (`updateDraft` evaluator spam, allowlist action `AuditTimelineItemResource`, query boolean `unread_only`, redaksi diagnostik AI multi-role) seluruhnya diperbaiki sebelum PR. Siap lanjut ke **Fase 2 (`E2-S4b`)**.
- **2026-12-14 (`/feature-spec E2-S4b` — Issue #27 Diterbitkan):** Memulai Fase 2 Frontend Next.js (Notification Center, Developer Studio Hub `/developer`, dan Submission Tracker `/developer/submissions/[id]` + BFF Layer).
- **2026-12-14 (`/review E2-S4b` — Issue #27 PASS & Epik COMPLETED):** Terimplementasi penuh pada branch `feature/issue-27-frontend-notifications-tracker` (`finish_lint` CLEAN, ESLint 0 warnings, `tsc --noEmit` 0 errors, Vitest `22/22` files / `81/81` tests pass, `next build` exit 0, Playwright `12/12` pass pada `1280x680` & `375x667`). Seluruh Epik `E2-S4` resmi tuntas.
