# Tech Spec (`Issue #41` / `E3-S3a`): Backend DB Feedback & Moderation Reports, Player Activity API, Evaluator Feedback & Admin Moderation + OpenAPI

> **Kontrak Rujukan:** `PRD.md` (`FR-12`, `FR-17`, `UJ-4`, `UJ-5`, `RULE-01`, `RULE-03`, `RULE-06`, `RULE-11`, `RULE-12`), `.agents/rules/ARCHITECTURE.md`.

---

## 1. Skema Database & Eloquent Models (`RULE-11` Strict `restrictOnDelete()`)
### 1.1 Tabel `content_feedbacks` (`2026_12_20_001100_create_content_feedbacks_and_community_reports_tables.php`)
- `id`: bigIncrements PK
- `game_id`: `foreignId('game_id')->constrained('games')->restrictOnDelete()`
- `game_version_id`: `foreignId('game_version_id')->nullable()->constrained('game_versions')->nullOnDelete()` *(resolusi eksplisit dalam transaksi: `published_version`)*
- `user_id`: `foreignId('user_id')->constrained('users')->restrictOnDelete()`
- `indicator_id`: `foreignId('indicator_id')->nullable()->constrained('classification_indicators')->nullOnDelete()`
- `feedback_type`: `string(40)` (`missing_indicator`, `understated_severity`, `overstated_severity`, `age_category_mismatch`, `other`)
- `suggested_severity`: `string(20)->nullable()` (`none`, `mild`, `moderate`, `strong`)
- `description`: `text`
- `evidence_note`: `string(500)->nullable()`
- `status`: `string(30)->default('pending')` (`pending`, `reviewed`, `actioned`, `dismissed`)
- `reviewed_by`: `foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete()`
- `reviewed_at`: `timestamp('reviewed_at')->nullable()`
- `resolution_notes`: `text('resolution_notes')->nullable()`
- `timestamps()`, `softDeletes()`
- Indeks: `['game_id', 'status', 'deleted_at']`, `['user_id', 'deleted_at', 'created_at']`, `['status', 'deleted_at', 'created_at']`

### 1.2 Tabel `community_reports` (FK Eksplisit Anti-Polymorphic Corruption)
- `id`: bigIncrements PK
- `game_id`: `foreignId('game_id')->constrained('games')->restrictOnDelete()`
- `reporter_id`: `foreignId('reporter_id')->constrained('users')->restrictOnDelete()`
- `target_type`: `string(30)` (`game`, `community_rating`)
- `target_id`: `unsignedBigInteger('target_id')`
- `reported_rating_id`: `foreignId('reported_rating_id')->nullable()->constrained('community_ratings')->restrictOnDelete()` *(non-null hanya saat `target_type === 'community_rating'`, FK sejati agar `with(['reportedRating.user'])` bebas lazy-loading & cross-entity leak!)*
- `reason_category`: `string(40)` (`spam`, `harassment`, `hate_speech`, `misleading_info`, `inappropriate_content`, `other`)
- `description`: `text`
- `status`: `string(30)->default('open')` (`open`, `in_review`, `resolved`, `dismissed`)
- `resolved_by`: `foreignId('resolved_by')->nullable()->constrained('users')->nullOnDelete()`
- `resolved_at`: `timestamp('resolved_at')->nullable()`
- `resolution_notes`: `text('resolution_notes')->nullable()`
- `action_taken`: `string(50)->nullable()` (`none`, `warning_issued`, `review_removed`)
- `timestamps()`, `softDeletes()`
- Indeks: `['status', 'deleted_at', 'created_at']`, `['reporter_id', 'deleted_at', 'created_at']`, `['target_type', 'target_id', 'status', 'deleted_at']`, `['game_id', 'deleted_at']`

---

## 2. Arsitektur Layanan, Hierarki Penguncian Kanonik, COI & State Machine (`[ADR]`)
1. **`[ADR-01]` Hierarki Penguncian Kanonik Universal (Zero Deadlock & Anti-TOCTOU):**
   - Urutan mutlak di semua service: **`Game -> User(s) (ORDER BY id ASC) -> CommunityRating (withTrashed) -> ContentFeedback / CommunityReport`**.
   - Semua pengecekan duplikasi (`pending` feedback per `(game_id, user_id, indicator_id)` atau `open/in_review` report per `(reporter_id, target_type, target_id)`) wajib dilakukan dengan `->lockForUpdate()` setelah mengunci `Game` & `User`.
2. **`[ADR-02]` `RULE-03` Anti-Oracle & `RULE-06` Multi-Role COI Lengkap:**
   - Rute `{slug}` (`/feedback-context`, `/content-feedback`, `/reports`) memakai middleware `['auth:sanctum', 'active_verified', 'throttle:api-authenticated']` (**tanpa** `role:player` di lapisan rute) dan memanggil `findVisiblePublicGameBySlugOrFail($slug)` lebih dulu (`404 PUBLIC_GAME_NOT_FOUND`), lalu `applyPublicVisibilityScope()` ulang di dalam `DB::transaction()`.
   - `StoreCommunityReportRequest::rules()` **tidak** memakai `Rule::exists('community_ratings', 'id')` pada `target_id` agar game `unreleased` tidak pernah membocorkan existence `422` vs `404`.
   - `CommunityRatingService::resolveGameInteractionConflict(Game $game, User $actor, string $context = 'rating')` dipakai ulang untuk `content_feedback` (mengembalikan `COI_SELF_FEEDBACK_FORBIDDEN` / `COI_EVALUATOR_CONFLICT_FORBIDDEN` / `PLAYER_ROLE_REQUIRED`).
   - `POST /reports` memverifikasi `role:player`, memastikan `target_id === $lockedGame->id` untuk `target_type === 'game'` (`422` jika beda), memverifikasi `CommunityRating` aktif + milik `$lockedGame->id` + penulisnya `Active & !trashed()` (`404 REPORTED_TARGET_NOT_FOUND`), dan memblokir `SELF_REPORT_FORBIDDEN` (`403`) bila pelapor melaporkan ulasan sendiri.
   - `GET & PATCH /evaluator/content-feedbacks`: menyaring/memblokir feedback atas game milik studio evaluator, game yang pernah disubmit evaluator (`Submission::withTrashed()->submitted_by`), dan feedback yang ditulis oleh `$evaluator->id` sendiri (`403 COI_SELF_REVIEW_FORBIDDEN`).
   - `PATCH /admin/reports/{communityReport}`: memblokir Admin multi-role memoderasi laporan yang dibuat sendiri (`$report->reporter_id === $admin->id`) atau menarget ulasan miliknya sendiri (`$reportedRating->user_id === $admin->id`) (`403 COI_SELF_MODERATION_FORBIDDEN`).
3. **`[ADR-03]` Transisi Status Deterministik & Moderasi Atomik:**
   - **ContentFeedback (`ContentFeedbackStatus`):** `pending -> reviewed|actioned|dismissed`; `reviewed -> actioned|dismissed`. Status terminal (`actioned`, `dismissed`) membalas `409 FEEDBACK_ALREADY_CLOSED`; transisi tidak sah membalas `409 INVALID_STATUS_TRANSITION`. `resolution_notes` wajib (>= 5 karakter) saat `actioned` atau `dismissed`.
   - **CommunityReport (`CommunityReportStatus`):** `open -> in_review|resolved|dismissed`; `in_review -> resolved|dismissed`. Terminal (`resolved`, `dismissed`) -> `409 REPORT_ALREADY_CLOSED`; transisi tidak sah -> `409 INVALID_STATUS_TRANSITION`.
   - **`remove_reported_review`:** Boolean opsional; wajib membalas `422` jika bernilai `true` saat `target_type !== 'community_rating'` atau `status !== 'resolved'`. Jika `true`, mengunci `CommunityRating::withTrashed()->lockForUpdate()` sebelum `CommunityReport`: bila masih aktif, melakukan soft-delete (`RULE-11`) + `AuditLogService` (`community_rating.moderated_deleted`) dan `action_taken = 'review_removed'`; bila sudah terhapus sebelumnya, tetap menandai `action_taken = 'review_removed'` secara idempoten. `action_taken` `warning_issued` / `none` divalidasi eksplisit.
4. **`[ADR-04]` Player Activity Hub, `withTrashed()` Relations, Notifications (`afterCommit`), & OpenAPI:**
   - `GET /api/v1/player/activity`: mendukung `?tab=overview|ratings|feedbacks|reports&per_page=10`, selalu mengembalikan `summary` (`ratings_count`, `feedbacks_count`, `reports_count`) plus `ratings` (`PlayerActivityRatingResource` khusus yang memuat relasi `game`), `feedbacks` (`ContentFeedbackResource`), `reports` (`CommunityReportResource`) tanpa menabrak skema `CommunityRatingResource` yang sudah rilis.
   - Semua relation query di Evaluator/Admin/Activity memakai `withTrashed()` pada parent lunak (`game`, `user`, `reporter`, `reportedRating.user`) + `indicator.defaultMinAgeCategory` agar nol `LazyLoadingViolationException`.
   - Notifikasi memakai `DB::afterCommit()` + `InAppNotificationService::notifyAccountIfEligible()` / `notifyRoles()` (`evaluator` bebas COI saat feedback masuk, `admin` saat laporan masuk, `reporter` & penulis ulasan saat ditindaklanjuti).
   - Route constraint `->whereNumber('contentFeedback')`, `->whereNumber('communityReport')`, serta registrasi Scramble `201`/`403`/`404`/`409` di `AppServiceProvider.php`.
