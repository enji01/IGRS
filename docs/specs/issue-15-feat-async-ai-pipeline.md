---
issue_number: 15
epic_story: "E2-S1"
branch: "feature/issue-15-async-ai-pipeline"
created_at: "2026-12-14"
status: "PLAN_APPROVED"
---

# Tech Spec: Async AI Pre-Rating Pipeline (`E2-S1`, Issue #15)

## 1. Tujuan & Batasan Kepatuhan
Membangun pipeline *Async AI Pre-Rating* end-to-end antara **Laravel Queue (`backend/`)** dan **Python FastAPI AI Service (`ai-service/`)** dengan kepatuhan mutlak terhadap:
- **RULE-01:** Hasil AI (`ai_results`) hanya rekomendasi pra-rating internal (`requires_human_review = true`), dilarang mengisi atau mengubah *Official Age Classification* game atau terekspos ke katalog publik (`GameResource` tetap bersih tanpa `aiResult`).
- **RULE-04:** Hanya memproses **teks** (judul game, deskripsi, changelog versi, catatan deklarasi konten, status & tingkat keparahan deklarasi per indikator) dan **screenshot** (`asset_type === 'screenshot'`). Aset `video`, `audio`, `document`, dan screenshot yang melewati batas ukuran/kuota dilewati dan dicatat eksplisit via `skipped_asset_types` ke `uncertainty_notes`. Kegagalan provider/FastAPI setelah maks 3 percobaan otomatis turun ke status `ai_unavailable` agar Evaluator tetap bisa memproses antrean.
- **RULE-09:** Seluruh transisi status (`submitted ➔ validation ➔ ai_analysis ➔ waiting_for_review | ai_unavailable`, serta `ai_unavailable ➔ ai_analysis` via manual retry berbatas) melewati `SubmissionStateMachine` di dalam `DB::transaction() + lockForUpdate()`.
- **RULE-10:** Screenshot dibaca langsung dari disk `'private'` oleh Laravel Worker dan dikirim server-to-server sebagai `image_base64` tervalidasi ukuran ke endpoint FastAPI terproteksi `X-Internal-Service-Token`, tanpa URL publik maupun `file_url` (zero SSRF surface).
- **RULE-12:** Transisi AI dicatat append-only ke `audit_logs` dengan aktor `System / AI Worker` (`actor_type = 'system'`, `actor_id = null`, `metadata: ['ip_address' => null, 'user_agent' => 'igrs-ai-worker']`).

## 2. Arsitektur Komponen

### A. Python FastAPI AI Service (`ai-service/`)
1. **Konfigurasi (`app/config.py` & `.env.example`):**
   - `AI_PROVIDER`: `heuristic` (default deterministik offline/demo, `BDR-004`), `gemini`, atau `openai`.
   - `AI_MODEL_VERSION`: string versi model (default `igrs-heuristic-v1`).
   - `AI_API_KEY`: opsional, wajib jika `AI_PROVIDER` adalah `gemini` atau `openai`.
   - `AI_REQUEST_TIMEOUT_SECONDS`: integer `> 0` (default `30`).
   - `AI_MAX_BODY_BYTES`: integer batas maksimum payload HTTP body (default `16777216` / 16 MB).
   - `INTERNAL_SERVICE_TOKEN`: string, default **`""` (kosong, BUKAN secret `.env.example`)**. Jika kosong di runtime, seluruh request ke `/api/v1/analyze` langsung ditolak `401`.
2. **Keamanan Internal & Batas Payload (`app/auth.py` & middleware ukuran):**
   - Dependency `require_internal_service_token` memverifikasi header `X-Internal-Service-Token`: wajib `bool(settings.internal_service_token)` AND `bool(header_token)` sebelum memanggil `hmac.compare_digest(header_token.encode("utf-8"), settings.internal_service_token.encode("utf-8"))` (mencegah `TypeError` saat header `None`).
   - Middleware batas body HTTP menolak `413 Payload Too Large` jika `Content-Length` atau total bytes melebihi `AI_MAX_BODY_BYTES`.
   - Validasi setiap screenshot base64: `mime_type` hanya `image/jpeg | image/png | image/webp`, base64 valid, panjang terdekode `<= 5 MB`, dan magic bytes header sesuai (`\xff\xd8\xff` JPEG, `\x89PNG` PNG, `RIFF....WEBP` WebP) — jika cacat kembalikan `422 Unprocessable Entity`.
3. **Skema Kontrak (`app/schemas.py` & `docs/api/ai-openapi.json`):**
   - `IndicatorInput`: `{ code: str, name: str, default_min_age_code: str | None = None }`
   - `ScreenshotInput`: `{ asset_id: int, filename: str = "", mime_type: Literal["image/jpeg", "image/png", "image/webp"], image_base64: str }` *(tanpa `file_url` untuk menutup SSRF & `RULE-10`)*
   - `AnalyzeRequest`: `{ submission_id: int, game_title: str, description: str, changelog: str | None = None, additional_notes: str | None = None, skipped_asset_types: list[str] = [], indicator_catalog: list[IndicatorInput] = [], content_declarations: dict[str, bool] = {}, declaration_severities: dict[str, str] = {}, screenshots: list[ScreenshotInput] = [] }`
   - `IndicatorFinding`: `{ indicator_code: str, detected: bool, severity: Literal["none", "mild", "moderate", "strong"], confidence_score: float[0..1], evidence_asset_ids: list[int], notes: str }`
   - `AnalyzeResponse`: `{ submission_id: int, recommended_age_category: Literal["SU", "3+", "7+", "13+", "15+", "18+"], overall_confidence: float[0..1], ai_model_version: str, ai_provider: str, uncertainty_notes: str, requires_human_review: Literal[True] = True, findings: list[IndicatorFinding] }`
   - Ekspor ulang `docs/api/ai-openapi.json` dari FastAPI `app.openapi()`.
4. **Multi-Provider Adapter (`app/analyzers.py`):**
   - **`HeuristicAnalyzer` (Default Offline/CI):** Analisis deterministik kata kunci (ID/EN) pada `game_title + description + changelog + additional_notes` + sinyal `content_declarations`/`declaration_severities` + screenshot terdekode. Menghasilkan temuan lengkap per indikator, menautkan `evidence_asset_ids` ke ID screenshot valid jika indikator terdeteksi, menghitung `recommended_age_category` dari severity/indikator tertinggi, dan menulis `uncertainty_notes` eksplisit untuk seluruh `skipped_asset_types` (`video`, `audio`, `document`, `oversized_screenshot`).
   - **`GeminiAnalyzer` & `OpenAiAnalyzer` (HTTP `httpx`):** Mengirim prompt JSON terstruktur + image inline/data-URI ke provider resmi dengan timeout `AI_REQUEST_TIMEOUT_SECONDS`. Kegagalan API key/HTTP/timeout/JSON invalid melempar `ExternalProviderError` -> FastAPI membalas `503 Service Unavailable` agar Laravel worker memicu auto-retry & fallback `ai_unavailable`.

### B. Backend Core Laravel (`backend/`)
1. **Database Schema (`create_ai_results_and_ai_job_logs_tables.php`):**
   - **`ai_results`:**
     - `id`, `submission_id` (`foreignId -> submissions.id`, `unique()`, `restrictOnDelete()`)
     - `recommended_category_id` (`nullable`, `foreignId -> classification_categories.id`, `nullOnDelete()`)
     - `recommended_age_code` (`string(20)->nullable()`)
     - `status` (`string(40)->index()` — `'completed'` | `'unavailable'`)
     - `overall_confidence` (`decimal(4, 3)->nullable()`)
     - `ai_provider` (`string(50)`)
     - `ai_model_version` (`string(100)`)
     - `uncertainty_notes` (`text->nullable()`)
     - `requires_human_review` (`boolean->default(true)`)
     - `findings` (`json->nullable()`)
     - `raw_response_meta` (`json->nullable()`)
     - `analyzed_at` (`timestamp->nullable()`)
     - `timestamps()`
   - **`ai_job_logs`:**
     - `id`, `submission_id` (`foreignId -> submissions.id`, `restrictOnDelete()`, `index()`)
     - `job_uuid` (`string(64)->nullable()->index()`)
     - `attempt_number` (`unsignedSmallInteger`)
     - `status` (`string(40)->index()` — `'processing'`, `'succeeded'`, `'retrying'`, `'failed_fallback'`)
     - `provider` (`string(50)->nullable()`)
     - `model_version` (`string(100)->nullable()`)
     - `http_status` (`unsignedSmallInteger->nullable()`)
     - `latency_ms` (`unsignedInteger->nullable()`)
     - `error_code` (`string(80)->nullable()`)
     - `error_message` (`text->nullable()`)
     - `started_at` (`timestamp->nullable()`), `finished_at` (`timestamp->nullable()`)
     - `timestamps()`, index `['submission_id', 'attempt_number']`. *(Query log terbaru WAJIB `orderByDesc('id')`).*
2. **State Machine (`SubmissionStateMachine.php`):**
   - Tambah `SubmissionStatus::AiAnalysis->value` pada `ALLOWED_TRANSITIONS[SubmissionStatus::AiUnavailable->value]` menjadi `[UnderEvaluation, WaitingForReview, AiAnalysis]` + perbarui `SubmissionStateMachineTest.php`.
3. **Konfigurasi (`config/services.php` & `.env.example`):**
   - `services.ai`: `base_url` (`AI_SERVICE_URL`, default `http://127.0.0.1:8001`), `token` (`AI_INTERNAL_SERVICE_TOKEN`), `timeout` (`AI_REQUEST_TIMEOUT_SECONDS`, default `30`), `max_screenshots` (`6`), `max_image_bytes` (`2621440` / 2.5 MB), `max_total_image_bytes` (`10485760` / 10 MB kumulatif), `max_attempts` (`3`), `backoff_seconds` (`[10, 30, 60]`), `retry_cooldown_seconds` (`60`), `max_manual_retries` (`3`).
4. **Orchestration (`AiPreRatingService.php` & `AnalyzeSubmissionJob.php`):**
   - Di `GameSubmissionService::submit()`: taruh `AnalyzeSubmissionJob::dispatch($submissionId)->afterCommit()` **tepat setelah** `DB::transaction(...)` mengembalikan model. *(Dalam PHPUnit `RefreshDatabase`, uji dispatch memakai `Queue::fake()`, sedangkan eksekusi job diuji langsung via `handle()`/`failed()`).*
   - Di `GameSubmissionService::deleteDraft()`: hapus defensif `AiJobLog::where('submission_id', ...)->delete()` & `AiResult::where('submission_id', ...)->delete()` sebelum `$lockedSubmission->forceDelete()`.
   - **`AnalyzeSubmissionJob`** (`$tries = 3`, `$backoff = [10, 30, 60]`):
     1. Buat baris `ai_job_logs` (`status = 'processing'`, `job_uuid = $this->job?->uuid() ?? Str::uuid()->toString()`, `attempt_number = max(1, $this->attempts())`) di **luar** transaksi bisnis agar tetap terekam walaupun transaksi gagal.
     2. Cek & lakukan transisi atomik (`DB::transaction + lockForUpdate()`):
        - Jika `submitted` ➔ `validation` ➔ `ai_analysis` + audit log `system.ai_analysis_started` (`actor = null`, `metadata: ['ip_address' => null, 'user_agent' => 'igrs-ai-worker']`).
        - Jika `validation` ➔ `ai_analysis` + audit log `system.ai_analysis_started`.
        - Jika `ai_analysis` (retry / manual retry) ➔ lanjut ke pemanggilan HTTP tanpa duplikasi audit start.
        - Selain itu (mis. `waiting_for_review`, `under_evaluation`, `approved`, deleted) ➔ tutup log sebagai `succeeded` / no-op dan `return`.
     3. Baca maks 6 screenshot dengan budget per file <= `2.5 MB` & total kumulatif <= `10 MB` (bungkus `Storage::disk()->get()` dalam `try/catch Throwable`, bila gagal baca/oversized catat ke `skipped_asset_types`), plus kumpulkan `video`, `audio`, `document` yang ada ke `skipped_asset_types`.
     4. Validasi `config('services.ai.token')` tidak kosong sebelum kirim; jika kosong atau respons FastAPI `401 | 403 | 413 | 422`, lempar `NonRetryableAiException`, tandai log `'retrying'`/`'failed_fallback'`, dan panggil `$this->fail($exception)` segera agar **tidak membuang waktu backoff 3x**.
     5. Validasi respons FastAPI:
        - `recommended_age_category` wajib ada di `classification_categories` (`ClassificationCategory::where('code', ...)->firstOrFail()`).
        - Filter `findings`: hanya `indicator_code` yang ada pada `classification_indicators` aktif; filter `evidence_asset_ids` memakai `array_intersect` terhadap ID screenshot asli milik submission ini (`RULE-10` anti-cross-tenant ID); validasi `severity` & clamp/validasi `confidence_score` `[0.0, 1.0]`.
     6. Simpan `ai_results` (`updateOrCreate(['submission_id' => ...])`, `status = 'completed'`), transisi `ai_analysis ➔ waiting_for_review`, update `ai_job_logs` (`status = 'succeeded'`, `latency_ms`), dan catat audit log `system.ai_analysis_completed`.
     7. Pada kegagalan transient (`5xx` / timeout / JSON corrupt): sanitasi `error_message` (maks 2000 karakter, hapus header/token), potong `error_code` (80), `provider` (50), `model_version` (100), update `ai_job_logs` (`status = 'retrying'`), lalu **rethrow**.
     8. Hook **`failed(Throwable $exception)`** (SATU-SATUNYA tempat memanggil `markUnavailable()`):
        - Di dalam `DB::transaction + lockForUpdate()`: lewati secara idempoten jika status bukan `submitted | validation | ai_analysis`. Jika masih `submitted`, transisi dulu `submitted -> validation -> ai_unavailable`; jika `validation | ai_analysis`, transisi langsung ke `ai_unavailable`.
        - Upsert `ai_results` (`updateOrCreate`) dengan mereset penuh kolom prediksi (`recommended_category_id = null`, `recommended_age_code = null`, `overall_confidence = null`, `findings = null`, `raw_response_meta = null`, `analyzed_at = null`, `status = 'unavailable'`, `ai_model_version = 'unavailable'`).
        - Update seluruh row `ai_job_logs` berstatus `'processing'`/`'retrying'` untuk `job_uuid` tersebut (atau log terbuka terbaru) ke `'failed_fallback'`.
        - Catat audit log `system.ai_fallback_unavailable` (`actor = null`, `metadata: ['ip_address' => null, 'user_agent' => 'igrs-ai-worker']`).
5. **API Endpoints, Policy, Scramble & Resource Hygiene:**
   - Route group `['auth:sanctum', 'active_verified', 'throttle:api-authenticated']` + `->whereNumber('submission')`:
     - `GET /api/v1/submissions/{submission}/ai-result` (`name: api.v1.submissions.ai-result.show`, middleware/can `viewAiResult,submission`)
     - `POST /api/v1/submissions/{submission}/ai-retry` (`name: api.v1.submissions.ai-result.retry`, middleware/can `retryAi,submission`)
   - **`SubmissionPolicy`:**
     - `viewAiResult()`: cek `$user->hasRole('admin')`, lalu `$user->hasRole('evaluator') && $submission->status !== SubmissionStatus::Draft`, BARU fallback `$this->ownsSubmission($user, $submission)`.
     - `retryAi()`: `$user->hasRole('admin') || ($user->hasRole('evaluator') && $submission->status !== SubmissionStatus::Draft)`.
   - **`GET /ai-result`:** Selalu mengembalikan `200 OK` jika submission ditemukan & terotorisasi: `{ data: { submission_id, submission_status, ai_result: AiResultResource|null, latest_job: AiJobLogSummaryResource|null } }`. `raw_response_meta` & stacktrace disembunyikan; `error_message` hanya ringkasan tersanitasi bagi Evaluator/Admin (`null` atau generik aman untuk Developer).
   - **`POST /ai-retry`:** Cek status `ai_unavailable` (`409 INVALID_STATUS_TRANSITION`), cek batas maks manual retries (`3` dari `audit_logs` action `'submission.ai_retry_triggered'`) -> `409 AI_RETRY_LIMIT_REACHED`, cek cooldown `60s` dari log terbaru -> `429 AI_RETRY_COOLDOWN`, transisi `ai_unavailable -> ai_analysis`, catat audit `submission.ai_retry_triggered` (`actor = $user`), dan dispatch `AnalyzeSubmissionJob::dispatch($submission->id)->afterCommit()`.
   - **`AppServiceProvider.php` Scramble:** Daftarkan respons `404` & `409` (& `429` pada `retry`) untuk kedua route baru dan regenerasi `docs/api/openapi.json`.

## 3. Rencana Pengujian (`/tdd` -> `/execute`)
1. **Python (`ai-service/`):** `test_health.py`, `test_analyze_auth.py` (missing/invalid token `401`, empty server secret `401`), `test_analyze_validation.py` (spoofed MIME / invalid base64 `422`, payload > limit `413`), `test_analyze_heuristic.py` (indikator, `evidence_asset_ids`, `skipped_asset_types`), `test_analyze_external_providers.py` (mocked Gemini/OpenAI `httpx`, error -> `503`).
2. **Backend PHPUnit (`backend/`):** `AiPreRatingServiceTest` (Unit: sanitasi, payload budget, cross-submission `evidence_asset_ids` filtering, state machine updates `SubmissionStateMachineTest`) + `AiPreRatingPipelineTest` (Feature: `Queue::fake()` saat `submit()`, sukses `Http::fake()` -> `waiting_for_review` + `ai_results` + `ai_job_logs` + system audit, `401`/`422` non-retryable fail-fast, transient `503` -> `failed()` -> `ai_unavailable` reset kolom, `GET /ai-result` RBAC + polling payload, `POST /ai-retry` cooldown & limit & RBAC).
3. **Contract Gates:** `php artisan scramble:export` + `api_linter.py` + `breaking_change_detector.py` + FastAPI `docs/api/ai-openapi.json` export.
