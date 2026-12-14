# Tech Spec — Issue #25: Backend In-App Notifications, Cross-Role Event Triggers & Developer Submission Tracker API (`E2-S4a`)

## 1. Tujuan & Batas Konteks
Menyediakan sistem notifikasi *in-app* terpusat lintas peran dan API pelacakan pengajuan (*Submission Tracker & Studio Hub*) bagi Developer beserta kontrak OpenAPI (`docs/api/openapi.json`):
1. Skema relasional `in_app_notifications` dengan kunci integer, indeks komposit (`user_id`, `read_at`, `created_at`), dan model `InAppNotification` terproteksi `#[Fillable([])]` agar hanya dimutasi lewat `InAppNotificationService`.
2. `InAppNotificationService` dengan event triggers aman via `DB::afterCommit()` pada peristiwa:
   - AI Pre-Rating selesai (`WaitingForReview`) & AI gagal (`AiUnavailable`): notifikasi ke Developer pemilik + Evaluator aktif/terverifikasi (kecuali COI).
   - *Minor Patch* fast-track `WaitingForReview`: notifikasi ke Evaluator aktif/terverifikasi (kecuali COI).
   - Keputusan Evaluator (`approved`, `revision_required`, `rejected`): notifikasi ke Developer pemilik.
   - Verifikasi studio (`registerProfile` & `resubmitRejectedProfile` ke Admin aktif kecuali pelaku; `verifyProfile` `verified`/`rejected` ke pendaftar bila akun aktif & terverifikasi email).
   - Helper `notifyRoles(...)` siap pakai untuk laporan komunitas `E3-S3`.
3. 3 endpoint Notifikasi (`/api/v1/notifications`, `PATCH /notifications/{notification}/read`, `POST /notifications/read-all`) terotorisasi ketat via `InAppNotificationPolicy`.
4. 2 endpoint Developer Hub & Tracker (`GET /api/v1/developer/submissions/{submission}/tracker`, `GET /api/v1/developer/dashboard`) yang memisahkan tegas `ai_result` (`RULE-01`) dari `decision_history`, bebas `LazyLoadingViolationException`, dan aman dari kebocoran `raw_response_meta` / `ip_address` / path privat.

---

## 2. Desain Arsitektur, Endpoint API & Keamanan

### 2.1 Migrasi & Model (`in_app_notifications`)
- Kolom: `id` (BIGINT), `user_id` (`foreignId('user_id')->constrained('users')->cascadeOnDelete()`), `event_type` (`string(80)`), `title` (`string(200)`), `body` (`text`), `action_url` (`string(255)->nullable()`), `metadata` (`json->nullable()`), `read_at` (`timestamp->nullable()`), `timestamps()`.
- Indeks komposit: `['user_id', 'read_at', 'created_at']`.
- Sanitasi `sanitizeActionUrl(?string $url)`: `trim()`, tolak karakter kontrol (`/[\x00-\x1F\x7F]/`), batas panjang `<= 255`, wajib diawali `/`, dan tolak awalan `//` maupun `/\`; selain itu dinormalkan menjadi `null`.

### 2.2 Kebijakan Otorisasi (`InAppNotificationPolicy` & `SubmissionPolicy`)
- **`InAppNotificationPolicy`** (cocok konvensi nama model + eksplisit `Gate::policy(InAppNotification::class, InAppNotificationPolicy::class)` di `AppServiceProvider::boot()`): `view` & `markRead` mengizinkan hanya bila `(int) $notification->user_id === (int) $user->id`, selain itu `403 NOTIFICATION_ACCESS_FORBIDDEN`.
- `GET /api/v1/developer/submissions/{submission}/tracker`: panggil `resolveSubmissionContextOrFail($submission)` (`404 SUBMISSION_PARENT_NOT_FOUND` jika game/versi soft-deleted) **sebelum** `Gate::authorize('view', $submission)` (`403 SUBMISSION_ACCESS_FORBIDDEN`), dan jangan pasang `->can('view', 'submission')` sebagai middleware route agar `404` selalu tertangkap lebih dahulu.
- `GET /api/v1/developer/dashboard`: tersedia bagi setiap user `auth:sanctum + active_verified`; jika belum punya profil studio atau profil soft-deleted, tetap mengembalikan `200` dengan `studio_profile: null` (`profile_archived: true` bila trashed), metrik 0, `recent_submissions: []`, dan `unread_notifications_count`.

### 2.3 Integritas Concurrency & Anti-COI Notification Triggers
- **Eliminasi Cross-User InnoDB FK Deadlock:** Seluruh trigger notifikasi di `AiPreRatingService`, `EvaluatorReviewService`, `GameSubmissionService`, dan `DeveloperVerificationService` didaftarkan via `DB::afterCommit(fn () => ...)` menggunakan scalar IDs / string snapshot sehingga tidak menahan row `X`-lock sekaligus `S`-lock FK `users` di dalam transaksi, sekaligus hanya terkirim bila transaksi benar-benar commit.
- **Anti-LazyLoading & Null-Parent Safety:** `InAppNotificationService` memakai query langsung (`Submission::query()`, `GameVersion::withTrashed()->find(...)`, `Game::withTrashed()->find(...)`, `DeveloperProfile::withTrashed()->find(...)`) tanpa lazy-loading relasi. Jika parent terhapus pada saat `afterCommit` (mis. skenario `AiPreRatingService::markUnavailable`), keluar aman tanpa melempar exception.
- `resolveSubmissionCoiExcludedUserIds(Submission $submission)` mengeksklusi `submission.submitted_by` serta `DeveloperProfile::withTrashed()->whereKey($game->developer_profile_id)->value('user_id')`.
- `resolveSubmissionDeveloperRecipients(Submission $submission)` hanya mengembalikan `user_id` milik akun aktif (`AccountStatus::Active`), terverifikasi email (`email_verified_at !== null`), non-deleted, pada studio yang tidak diarsipkan (`!$profile->trashed()`).

### 2.4 Agregasi `/developer/dashboard` & Kontrak `DeveloperSubmissionTrackerResource`
- **Agregasi `counts` `/developer/dashboard`:** Dihitung berbasis **submission aktif terbaru per `games.id`** (`MAX(submissions.id)` pada `game_versions` dan `submissions` non-trashed), selaras `listDeveloperGames()`:
  - `total_games`: jumlah game non-trashed milik studio
  - `draft_count`: game dengan latest submission `draft`
  - `in_review_count`: game dengan latest submission dalam 6 status proses (`submitted`, `validation`, `ai_analysis`, `waiting_for_review`, `ai_unavailable`, `under_evaluation`)
  - `revision_required_count`: game dengan latest submission `revision_required`
  - `approved_count`: game dengan latest submission `approved`
  - `rejected_count`: game dengan latest submission `rejected`
  - `released_count`: jumlah game non-trashed milik studio dengan `games.release_status === 'released'`
  - `recent_submissions`: `GameResource::collection(...)` maks. 5 game terbaru (`orderByDesc('updated_at')->orderByDesc('id')`) lengkap dengan `officialAgeCategory`, `genres`, `platforms`, `versions.submissions` `withCount('assets')`.
- **`DeveloperSubmissionTrackerResource` (`GET /api/v1/developer/submissions/{submission}/tracker`):**
  - `submission`: `SubmissionResource` lengkap (`gameVersion.game.{officialAgeCategory, genres, platforms}`, `assets`, `contentDeclaration.details.indicator.defaultMinAgeCategory`) **tanpa** eager-load `aiResult` pada `$submission` (agar `ai_result` tidak terduplikasi di dalam `submission`).
  - `ai_result`: `AiResultResource` diambil terpisah (`AiResult::where('submission_id', $submission->id)->first()`), atau `null`.
  - `latest_ai_job`: `AiJobLogSummaryResource` atau `null` (`error_code` / `error_message` tersensor null).
  - `decision_history`: `RatingDecisionResource::collection(...)` pada `game_version_id` terkait, urut terbaru, lengkap eager-load `submission:id,game_version_id,attempt_number`, `submission.gameVersion` (`withTrashed()`), `decider:id,full_name,username`, `ageCategory`.
  - `audit_timeline`: `AuditTimelineItemResource::collection(...)` dari `AuditLog` (`auditable_type = (new Submission)->getMorphClass()`, `auditable_id = $submission->id`) menggunakan **static allowlist `match ($log->action)`** sehingga hanya memancarkan label aman tanpa menyentuh `new_values['reason']`, `storage_key`, `actor_email`, `ip_address`, `user_agent`, atau relasi `$log->actor`.

### 2.5 OpenAPI (`AppServiceProvider.php` & `docs/api/openapi.json`)
- Tambahkan route names pada transformer `AppServiceProvider.php`: `404` untuk `api.v1.notifications.read` & `api.v1.developer.submissions.tracker`, `422` untuk `api.v1.notifications.index`, serta skema typed `InAppNotificationResource`, `DeveloperSubmissionTrackerResource`, `DeveloperDashboardResource`, dan `AuditTimelineItemResource`.

---

## 3. Peta Berkas & Pengujian
- **Migrasi & Model:**
  - `backend/database/migrations/2026_12_14_000900_create_in_app_notifications_table.php` *(baru)*
  - `backend/app/Models/InAppNotification.php` *(baru)*
  - `backend/app/Models/User.php`
- **Services, Policies & Hooks:**
  - `backend/app/Services/InAppNotificationService.php` *(baru)*
  - `backend/app/Policies/InAppNotificationPolicy.php` *(baru)*
  - `backend/app/Services/{AiPreRatingService,EvaluatorReviewService,GameSubmissionService,DeveloperVerificationService}.php`
- **Controllers, Resources, Routes & OpenAPI:**
  - `backend/app/Http/Controllers/Api/V1/NotificationController.php` *(baru)*
  - `backend/app/Http/Controllers/Api/V1/Developer/{DeveloperSubmissionController,DeveloperGameController}.php`
  - `backend/app/Http/Resources/Api/V1/{InAppNotificationResource,AuditTimelineItemResource,DeveloperSubmissionTrackerResource,DeveloperDashboardResource}.php` *(baru)*
  - `backend/routes/api.php`, `backend/app/Providers/AppServiceProvider.php`, `docs/api/openapi.json`
- **Tests:**
  - `backend/tests/Feature/Api/V1/Notification/NotificationWorkflowTest.php` *(baru)*
  - `backend/tests/Feature/Api/V1/DeveloperSubmission/SubmissionTrackerAndDashboardTest.php` *(baru)*
