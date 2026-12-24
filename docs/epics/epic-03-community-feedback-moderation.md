---
epic_name: "Community Content Feedback, Moderation Reports & Player/Evaluator/Admin Hubs (E3-S3)"
created_at: "2026-12-20"
status: "COMPLETED"
milestone: "Epik 3: Etalase Publik, Ekosistem Komunitas, Hardening & Rilis"
---

# EPIK: Community Content Feedback, Report Game/Review, & Moderasi Terintegrasi (`E3-S3`)

## 1. Latar Belakang & Nilai Bisnis
Selain menilai kualitas bermain lewat 5-aspek rating (`E3-S2`), `Player` memerlukan mekanisme terstruktur untuk melaporkan dugaan ketidaksesuaian indikator konten IGRS (**Content Feedback**) bagi `Evaluator`, serta melaporkan game atau ulasan spam/abusif (**Community Report**) bagi `Administrator` (`FR-17`, `UJ-4`, `UJ-5`), disertai hub aktivitas di `/dashboard`, panel tinjauan *Content Feedback* di `/evaluator`, dan antrean moderasi `/admin/reports`.

## 2. Konsensus Arsitektur & Invariant Inti
- **`RULE-01` & `RULE-06` Separation + COI:** *Content Feedback* masuk sebagai masukan tinjauan bagi `Evaluator` tanpa memodifikasi klasifikasi resmi secara otomatis. Developer pemilik game maupun Evaluator penilai game terkait diblokir mengirimkan *Content Feedback* (`COI_SELF_RATING_FORBIDDEN` / `COI_EVALUATOR_CONFLICT_FORBIDDEN` dari `CommunityRatingService`), dan `Player` tidak dapat melaporkan ulasan miliknya sendiri (`403 SELF_REPORT_FORBIDDEN`).
- **`RULE-03` Anti-Oracle:** Seluruh endpoint publik/terautentikasi berbasis `{slug}` memvalidasi visibilitas rilis publik via `PublicCatalogService::findVisiblePublicGameBySlugOrFail()` sebelum memeriksa role/COI (`404 PUBLIC_GAME_NOT_FOUND`).
- **`RULE-11` & `RULE-12` Governance & Audit Trail:** Moderasi ulasan oleh Admin menggunakan `SoftDeletes` pada `community_ratings` secara atomik bersama pembaruan `community_reports`, pencatatan `audit_logs`, dan notifikasi `in_app_notifications` dalam `DB::transaction()`.

## 3. Master Checklist Pelaksanaan
- [x] **Fase 1 (`E3-S3a`):** Backend DB `content_feedbacks` & `community_reports`, Services & COI Guard, Player Activity + Feedback/Report + Evaluator Feedback + Admin Report Moderation APIs + OpenAPI Contract (Target Modul: `backend/`, `docs/api/openapi.json`) — Status: Selesai (Issue #41)
- [x] **Fase 2 (`E3-S3b`):** Frontend Next.js `/games/[slug]/feedback`, `/dashboard` Player Activity Hub, `/evaluator` Content Feedback Triage, `/admin/reports` Moderation Queue + BFF + Playwright (Target Modul: `frontend/`) — Status: Selesai (Issue #43)

## 4. Log Perjalanan, Utang Teknis, & Keputusan Penting
- **2026-12-20 (`/feature-spec E3-S3a` — Issue #41 Diterbitkan):** Membuka `E3-S3` secara *Contract-First* menjadi `E3-S3a` (Backend Schema & API) dan `E3-S3b` (Frontend 4-Role UI & BFF).
- **2026-12-24 (`E3-S3a` Selesai — Issue #41 Siap Merge):** Migrasi `content_feedbacks` & `community_reports` (`restrictOnDelete()` + FK eksplisit `reported_rating_id` + `SoftDeletes`), 5 Enum + 2 Model, 8 endpoint API (`GET/POST /games/{slug}/feedback-context|content-feedback|reports`, `GET /player/activity`, `GET/PATCH /evaluator/content-feedbacks*`, `GET/PATCH /admin/reports*`), pengamanan anti-deadlock `lockForUpdate()`, `MODERATED_RATING_RESTORE_FORBIDDEN`, COI multi-role penuh, `pint --test` lolos, OpenAPI `0 Errors / 0 Breaking Changes`, dan PHPUnit `108 passed (1,314 assertions)`. Menuju `E3-S3b`.
- **2026-12-24 (`/feature-spec E3-S3b` — Issue #43 Diterbitkan):** Membuka Fase 2 untuk `/games/[slug]/feedback`, `/dashboard` Player Activity Hub, `/evaluator` Content Feedback Triage, `/admin/reports` Moderation Queue, 8 BFF proxy routes, dan E2E multi-viewport.
- **2026-12-24 (`E3-S3b` Selesai — Issue #43 Siap Merge):** Mengimplementasikan validator & sanitizer `community-feedback.ts`, pemetaan 5 `event_type` notifikasi di `notification.ts`, 8 rute BFF Next.js (`same-origin` CSRF + `session_only` + anti-oracle slug + integer ID validation + strip `links`/`meta.path` + avatar sanitization), server loaders `<Suspense>` untuk `CacheComponents: true`, 4 komponen UI (`GameFeedbackHub`, `PlayerActivityPanel`, `EvaluatorContentFeedbackPanel`, `AdminReportsPanel`), 3 halaman baru (`/games/[slug]/feedback`, `/evaluator`, `/admin/reports`), tautan dari `/games/[slug]`, `/dashboard`, `/evaluator/queue`, dan `AdminNavTabs`. Smart Triage menyelesaikan seluruh temuan review termasuk paritas kode error Laravel Issue #41 dan batas `per_page`; ESLint, `tsc --noEmit`, Vitest (`29/29` files, `112/112` tests), `next build`, dan Playwright multi-viewport (`10/10` pass di `1280x680` & `375x667`) hijau. Epik `E3-S3` tuntas 100%.
