---
issue_number: 17
epic_story: "E2-S2a"
branch: "feature/issue-17-evaluator-workbench-api"
created_at: "2026-12-14"
status: "PLAN_APPROVED"
---

# Tech Spec: Backend Evaluator Queue, Workbench API & Rating Decisions (`E2-S2a`, Issue #17)

## 1. Tujuan & Batasan Kepatuhan
Menyediakan fondasi API & mesin keputusan resmi Evaluator untuk antrean pengajuan (`FR-08`) serta evaluasi manual + keputusan klasifikasi IGRS (`FR-09`) dengan kepatuhan mutlak:
- **RULE-01:** `ai_results` tetap rekomendasi internal; hanya `RatingDecision` (`approved`) Evaluator yang menentukan `games.official_age_category_id`.
- **RULE-02:** Klasifikasi resmi hanya boleh mengacu ke 6 kategori usia aktif IGRS (`classification_categories`: `SU`, `3+`, `7+`, `13+`, `15+`, `18+`).
- **RULE-03:** Keputusan `approved` menyetel `game_versions.is_published_version = true` dan melepas flag dari versi lama, namun **tidak** mengubah `games.release_status` (tetap sesuai status rilis developer sehingga game `Unreleased` tidak bocor).
- **RULE-05 & Conflict-of-Interest (Anti-Bypass Soft Delete):** Endpoint `/api/v1/evaluator/*` dikunci ketat dengan `role:evaluator`. Pengguna multi-role dilarang mengevaluasi pengajuan yang disubmit oleh dirinya sendiri (`submitted_by === $user->id`) ATAU milik `DeveloperProfile` dirinya termasuk profil yang di-soft-delete (`DeveloperProfile::withTrashed()->where('user_id', $user->id)->value('id')`) -> tolak `403 SELF_EVALUATION_FORBIDDEN` dan kecualikan dari antrean.
- **RULE-09 & Deterministic Lock Order (Anti-Deadlock):** Seluruh transisi status (`waiting_for_review | ai_unavailable ➔ under_evaluation ➔ approved | revision_required | rejected`) melewati `SubmissionStateMachine` di dalam `DB::transaction()`. Urutan penguncian `lockForUpdate()` deterministik wajib: **`Submission (target) ➔ Evaluation (target) ➔ GameVersion (target + seluruh versi is_published_version = true milik game tersebut urut ORDER BY id ASC) ➔ Game (target) ➔ User (aktor)`**. Dilarang mengeksekusi bulk `UPDATE game_versions` *setelah* mengunci `Game`.
- **RULE-11 & RULE-12:** `rating_decisions` bersifat *append-only* (`LogicException` pada `updating` & `deleting`), dan seluruh aksi Evaluator tercatat di `audit_logs` bersama re-verifikasi aktor aktif di dalam transaksi (anti-TOCTOU).

## 2. Skema Database (`2026_12_14_000800_create_evaluations_and_rating_decisions_tables.php`)
1. **`evaluations`:**
   - `id`, `submission_id` (`foreignId -> submissions.id`, `unique()`, `restrictOnDelete()`), `evaluator_id` (`foreignId -> users.id`, `restrictOnDelete()`)
   - `recommended_category_id` (`nullable`, `foreignId -> classification_categories.id`, `nullOnDelete()`)
   - `assessment_summary` (`text->nullable()`)
   - `started_at` (`timestamp->nullable()`), `completed_at` (`timestamp->nullable()`)
   - `timestamps()`
2. **`evaluation_details`:**
   - `id`, `evaluation_id` (`foreignId -> evaluations.id`, `restrictOnDelete()`), `indicator_id` (`foreignId -> classification_indicators.id`, `restrictOnDelete()`)
   - `is_present` (`boolean->default(false)`), `severity` (`string(50)->default('none')`), `evaluator_notes` (`text->nullable()`)
   - `timestamps()`, `unique(['evaluation_id', 'indicator_id'], 'eval_details_eval_ind_unique')`
3. **`rating_decisions`:**
   - `id`, `submission_id` (`foreignId -> submissions.id`, `restrictOnDelete()`, `index()`), `evaluation_id` (`nullable`, `foreignId -> evaluations.id`, `nullOnDelete()`), `decided_by` (`foreignId -> users.id`, `restrictOnDelete()`)
   - `decision` (`string(40)->index()` — `'approved'` | `'revision_required'` | `'rejected'`)
   - `age_category_id` (`nullable`, `foreignId -> classification_categories.id`, `nullOnDelete()`)
   - `decision_reason` (`text`), `ai_agreed` (`boolean->nullable()`), `decided_at` (`timestamp->index()`), `timestamps()`
   - **`RatingDecision::booted()`:** Melempar `LogicException` pada event `updating` dan `deleting` (100% *append-only*).
4. **`GameSubmissionService::deleteDraft()` Guard:** Jika `RatingDecision` atau `Evaluation` pernah tercatat untuk `submission_id` tersebut, tolak dengan `409 DRAFT_DELETE_FORBIDDEN` sebelum `forceDelete()`.

## 3. Spesifikasi Resource & Anti-Lazy-Loading (`Model::preventLazyLoading()`)
- **`ClassificationCategoryResource`:** `id`, `code`, `name`, `min_age`, `description`, `sort_order`.
- **`EvaluatorStudioSummaryResource`:** `id`, `studio_name`, `country`, `verification_status`, `deleted_at` *(hanya metadata studio publik/audit aman; tidak mengekspos `contact_phone`, `supporting_document_note`, atau `rejection_reason`)*.
- **`EvaluationDetailResource`:** `id`, `indicator_id`, `is_present`, `severity`, `evaluator_notes`, `indicator` (`whenLoaded('indicator')`).
- **`EvaluationResource`:** `id`, `submission_id`, `evaluator_id`, `evaluator` (`whenLoaded('evaluator')` -> `{ id, full_name, username }`), `recommended_category_id`, `recommended_category` (`whenLoaded('recommendedCategory')`), `assessment_summary`, `started_at`, `completed_at`, `details` (`whenLoaded('details')`), `updated_at`.
- **`RatingDecisionResource`:** `id`, `submission_id`, `evaluation_id`, `version_number` & `attempt_number` (`whenLoaded('submission')` dengan `gameVersion`), `decided_by`, `decider` (`whenLoaded('decider')` -> `{ id, full_name, username }`), `decision`, `age_category` (`whenLoaded('ageCategory')`), `decision_reason`, `ai_agreed`, `decided_at`.
- **`EvaluatorQueueItemResource`:** Proyeksi eksplisit (`submission_id`, `status`, `attempt_number`, `submitted_at`, `game` `{ id, title, slug, game_mode, official_age_category }`, `version` `{ id, version_number, update_type }`, `studio` `EvaluatorStudioSummaryResource|null`, `ai_status`, `ai_recommended_age_code`, `ai_confidence`, `assigned_evaluator` `{ id, full_name, username }|null`, `started_at`).
- **`GameResource` & `SubmissionResource`:** Tambahkan `official_age_category` (`whenLoaded('officialAgeCategory')`), `developer_profile` (`whenLoaded('developerProfile')` via `EvaluatorStudioSummaryResource`), serta `evaluation` (`whenLoaded('evaluation')`) di `SubmissionResource`. Dilarang mengakses relasi lazy pada model hasil `lockForUpdate()` — query `AiResult::where('submission_id', ...)->first()` secara eksplisit!

## 4. Endpoint API & Kebijakan Otorisasi
Grup middleware: `['auth:sanctum', 'active_verified', 'role:evaluator', 'throttle:api-authenticated']`.

1. **`GET /api/v1/evaluator/queue` (`api.v1.evaluator.queue.index`):**
   - FormRequest `ListEvaluatorQueueRequest`:
     - `status`: `nullable|string`, normalisasi `Str::lower(trim(...))`, `Rule::in(['active', 'waiting_for_review', 'ai_unavailable', 'under_evaluation', 'revision_required', 'approved', 'rejected', 'all'])` (default `'active'`, menolak `'draft'` & nilai tak dikenal dengan `422`).
     - `search`: `nullable|string|max:100`, escape wildcard `LIKE` (`\`, `%`, `_`) seperti `AdminUserRoleService`.
     - `page`: `nullable|integer|min:1`.
     - `per_page`: `nullable|integer|min:1|max:50` (plus clamping server `min(max($perPage, 1), 50)`).
   - Filter wajib: hanya submission dengan `status !== 'draft'`, `gameVersion` & `game` tidak terhapus (`whereNull('deleted_at')`), `submitted_by !== $user->id`, dan `game.developer_profile_id !== $withTrashedStudioId`.
   - Eager loading penuh (`gameVersion.game.developerProfile` dengan `withTrashed()`, `gameVersion.game.officialAgeCategory`, `aiResult`, `evaluation.evaluator:id,full_name,username`).
   - Urut FIFO aman NULL: `ORDER BY COALESCE(submissions.submitted_at, submissions.created_at) ASC, submissions.id ASC`.
   - Respons: `EvaluatorQueueItemResource::collection($paginator)`.

2. **`GET /api/v1/evaluator/reviews/{submission}` (`api.v1.evaluator.reviews.show`):**
   - Jika `gameVersion` atau `game` null/trashed -> `404 SUBMISSION_PARENT_NOT_FOUND`.
   - Policy `SubmissionPolicy@viewForEvaluation`: `$user->loadMissing('roles')`; tolak `403 DRAFT_NOT_EVALUABLE` jika status `draft`; tolak `403 SELF_EVALUATION_FORBIDDEN` jika `submitted_by === $user->id` atau studio owner (pakai `withTrashed()`).
   - Mengembalikan `{ data: { submission, evaluation, decision_history, categories, indicators } }` di mana `decision_history` mencakup seluruh `RatingDecision` lintas versi milik `Game` tersebut (`decided_at DESC, id DESC`).

3. **`POST /api/v1/evaluator/reviews/{submission}/start` (`api.v1.evaluator.reviews.start`):**
   - Policy `SubmissionPolicy@evaluate` (konsisten tolak `draft` `403 DRAFT_NOT_EVALUABLE` dan self-evaluation `403 SELF_EVALUATION_FORBIDDEN`).
   - Dalam transaksi berurutan lock (`Submission -> Evaluation -> GameVersion -> Game -> User`):
     - Re-verifikasi aktor `$lockedUser` aktif, verified, dan masih memiliki role `evaluator`.
     - Jika sudah `under_evaluation`: jika `evaluation.evaluator_id === $user->id` -> kembalikan `200` idempoten (tanpa audit log duplikat); jika evaluator lain -> `409 EVALUATION_CLAIMED_BY_OTHER`.
     - Validasi `SubmissionStateMachine` (`waiting_for_review | ai_unavailable -> under_evaluation`).
     - Buat/reset `Evaluation` (`evaluator_id = $user->id`, `started_at = now()`, `completed_at = null`), simpan `under_evaluation`, catat audit log `evaluator.evaluation_started`.
   - Respons: `200` `{ data: SubmissionResource (memuat gameVersion.game.officialAgeCategory, evaluation.evaluator, evaluation.details.indicator) }`.

4. **`PUT /api/v1/evaluator/reviews/{submission}/assessment` (`api.v1.evaluator.reviews.assessment.upsert`, Policy `evaluate`):**
   - FormRequest `SaveAssessmentRequest` (`prepareForValidation()` men-trim `assessment_summary` & `details.*.evaluator_notes`):
     - `recommended_category_id`: `nullable|integer|Rule::exists('classification_categories', 'id')->where('is_active', true)`
     - `assessment_summary`: `nullable|string|max:5000`
     - `details`: `required|array|min:1`, item: `indicator_id` (`distinct|Rule::exists('classification_indicators', 'id')->where('is_active', true)`), `is_present` (`required|boolean`), `severity` (`required|in:none,mild,moderate,strong`), `evaluator_notes` (`nullable|string|max:1000`).
     - Cross-validation: `is_present=true` + `severity=none` -> `422`; `is_present=false` menormalkan `severity` menjadi `'none'`.
   - Service (`DB::transaction()` lock `Submission -> Evaluation -> User`):
     - Cek status === `under_evaluation` (`409 SUBMISSION_NOT_UNDER_EVALUATION`) dan `evaluation.evaluator_id === $user->id` (`409 EVALUATION_CLAIMED_BY_OTHER`).
     - Full-sync `evaluation_details` + simpan `recommended_category_id` & `assessment_summary` + catat audit `evaluator.assessment_saved`.
   - Respons: `200` `{ data: EvaluationResource (memuat evaluator, recommendedCategory, details.indicator) }`.

5. **`POST /api/v1/evaluator/reviews/{submission}/decision` (`api.v1.evaluator.reviews.decision.store`, Policy `evaluate`):**
   - FormRequest `StoreDecisionRequest` (`prepareForValidation()` men-trim `decision_reason`):
     - `decision`: `required|in:approved,revision_required,rejected`
     - `age_category_id`: wajib ada + aktif (`Rule::exists(...)->where('is_active', true)`) saat `decision === 'approved'`; **dilarang diisi (`422` via `after()`)** jika `decision !== 'approved'`.
     - `decision_reason`: `required|string|min:10|max:5000`.
   - Service (`DB::transaction()` dengan lock order `Submission -> Evaluation -> GameVersion (target + published siblings ORDER BY id ASC) -> Game -> User`):
     - Re-verifikasi `$lockedUser`, status === `under_evaluation` (`409 INVALID_STATUS_TRANSITION`), dan `evaluation.evaluator_id === $user->id` (`409 EVALUATION_CLAIMED_BY_OTHER`).
     - Jika `decision === 'approved'`:
       - Pastikan `EvaluationDetail` mencakup seluruh `classification_indicators` aktif tanpa inkonsistensi (`is_present=true && severity='none'`); jika belum lengkap lempar `ValidationException::withMessages(['evaluation' => [...]])` (`422`).
       - Set `Game.official_age_category_id = $ageCategory->id`.
       - Lepas `is_published_version = false` pada versi sibling yang sudah di-lock, set `$lockedVersion->is_published_version = true` dan `published_at = now()`, tanpa menyentuh `Game.release_status` (`RULE-03`).
       - Hitung `ai_agreed`: query `AiResult::where('submission_id', $locked->id)->first()`, jika `status === 'completed' && recommended_category_id !== null`, bandingkan dengan `$ageCategory->id`; jika tidak -> `null`.
     - Jika `revision_required | rejected`: `age_category_id = null`, `ai_agreed = null`.
     - Transisi `SubmissionStateMachine`, set `evaluation.completed_at = now()` (mempertahankan `evaluation.recommended_category_id` sebagai catatan pra-keputusan), buat row append-only `RatingDecision`, dan catat audit `evaluator.decision_submitted`.
   - Respons: `200` `{ data: { submission: SubmissionResource, evaluation: EvaluationResource, decision: RatingDecisionResource } }`.

## 5. Scramble OpenAPI & Pengujian
- Daftarkan `404` pada `show, start, assessment.upsert, decision.store` dan `409` pada `start, assessment.upsert, decision.store` di `AppServiceProvider.php` (biarkan `422` berasal otomatis dari `FormRequest` agar tidak bentrok). Ekspor `docs/api/openapi.json` (`0 warnings`), cek `api_linter.py` (`0 Errors`) & `breaking_change_detector.py` (`0 Breaking Changes`).
- Unit & Feature tests di `EvaluatorReviewServiceTest.php` & `EvaluatorReviewWorkflowTest.php`.
