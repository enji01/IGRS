---
issue_number: 19
epic_story: "E2-S2b"
branch: "feature/issue-19-frontend-evaluator-workbench"
created_at: "2026-12-14"
status: "PLAN_APPROVED"
---

# Tech Spec & Overnight UI Contract: Frontend Evaluator Queue & Split-Screen Review Workbench (`E2-S2b`, Issue #19)

## 1. Tujuan & Kepatuhan Konstitusi (`DESIGN.md` & `PRD.md`)
Membangun antarmuka Next.js App Router dan lapisan BFF terotorisasi untuk `Evaluator`:
- **Rute Terpadu:** `/evaluator/queue` (Antrean Evaluasi) dan `/evaluator/reviews/[id]` (*Unified Split-Screen Review Workbench*), serta tautan `Antrean Evaluasi` (`whitespace-nowrap`) di Navbar (`SiteHeaderSession`, `MobileMenuToggle`) dan `/dashboard` **khusus** pengguna dengan role `evaluator` (`role.slug.toLowerCase() === "evaluator"`).
- **The Regulatory Separation Rule (`RULE-01` / `DESIGN.md` §2):** Panel *AI Pre-Rating* wajib menampilkan banner *"Preliminary — Rekomendasi AI Internal (Bukan Keputusan Resmi)"* terpisah dari komponen badge *Official Age Classification* (`IgrsAgeBadge`: `SU`, `3+`, `7+`, `13+`, `15+`, `18+`).
- **The Tabular Data Rule (`DESIGN.md` §2):** Skor *confidence* AI (dikonversi dari float `[0.0..1.0]` menjadi `Math.round(val * 100)%`), versi (`v1.0.0`), tanggal, dan ID menggunakan `tabular-nums`.
- **Proteksi Aset Privat (`RULE-10`):** Seluruh media (cover, screenshot `#asset_id`, `<video controls>` via HTTP `Range`, `<audio controls>`, dan tautan dokumen PDF) dimuat ketat melalui proxy `/api/assets/[id]` dengan `rewriteSubmissionAssetUrls` pada seluruh fetch SSR & mutasi BFF agar URL/path backend privat tidak pernah bocor ke DOM.
- **Kepatuhan `DESIGN.md` & `finish_lint.py`:**
  - Gunakan kelas CSS `.workbench-sticky-panel` di `frontend/src/app/globals.css` (`@media (min-width: 1024px) { max-height: calc(100vh - 6rem); overflow-y: auto; }`) + `lg:sticky lg:top-20 lg:self-start`, BUKAN Tailwind arbitrary brackets `lg:max-h-[...]`.
  - Kedua kolom grid memakai `min-w-0` (`lg:col-span-7 min-w-0` & `lg:col-span-5 min-w-0`) agar bebas overflow horizontal di `375x667` dan `1280x680`.
  - Gunakan `shadow-xs` (`shadow-overlay` khusus modal), hindari `uppercase tracking-wide+`, hindari 3+ segmen `·`, hindari karakter `→` di teks tombol/link, wajib `text-ink-secondary` (`>= 4.5:1` WCAG AA) pada latar `--bg-subtle` / alert, tap target `min-h-11 sm:min-h-10`, floor font `text-xs` (`12px`), dan zero `@example.com` di luar berkas test.
- **0 Copy Leak & Rekonsiliasi Konstanta Backend:** Seluruh copy UI berbahasa Indonesia bersih tanpa istilah teknis internal (`PHP`, `Laravel`, `Next.js`, `FastAPI`, `storage_key`, `SQL`). `decision_reason` trimmed `10..5000` char, `assessment_summary` max `5000`, `evaluator_notes` max `1000`.

## 2. Kontrak UI Mode Overnight (`/prototype`)
1. **Satu Frame / Tab = Satu State & 5 Mandatory States (`/evaluator/queue`):**
   - **Loading:** Skeleton bar filter + 3 kartu skeleton.
   - **Default:** Filter status (`active` default, `waiting_for_review`, `ai_unavailable`, `under_evaluation`, `revision_required`, `approved`, `rejected`, `all`), kotak pencarian judul/studio, kartu antrean dengan `SubmissionStatusBadge`, usulan AI internal + confidence `tabular-nums` (terpisah dari badge resmi bila ada), `assigned_evaluator` bila diklaim, dan paginasi clamped `page`. Filter & search mengelola state klien lokal + `window.history.replaceState` tanpa memicu loop RSC rerender.
   - **Empty:** Pesan kosong terarah + CTA `"Reset Filter Antrean"` bila filter aktif.
   - **Error:** `FormAlert` terarah + tombol `"Muat Ulang Antrean"`.
   - **Forbidden (`403`):** Halaman `403 — Akses Terbatas` dengan tombol kembali ke `/dashboard`.

2. **Unified Split-Screen Workbench (`/evaluator/reviews/[id]`):**
   - **Panel Kiri (`lg:col-span-7 min-w-0`) — 4 Tab Evidence (`role="tablist"`):**
     1. `Ringkasan & Deklarasi`: Deskripsi game, versi & changelog, `EvaluatorStudioSummaryResource` (tanpa PII), genre/platform, dan tabel Deklarasi Konten 8 indikator.
     2. `Aset & Video`: Kartu cover + screenshot (badge `#asset_id` + callback ref scroll target saat dilompati dari bukti AI), `<video controls preload="metadata" src="/api/assets/[id]">`, `<audio controls>`, dan tautan dokumen PDF aman.
     3. `Hasil AI Pre-Rating`: Banner *"Preliminary — Rekomendasi AI Internal (Bukan Keputusan Resmi)"*, status AI (`completed` / `unavailable`), usulan kategori & `overall_confidence` (`0..1` -> `%` `tabular-nums`), provider/model, `uncertainty_notes`, tabel temuan (`indicator_code`, `detected`, `severity`, `confidence_score`, `notes`) + tombol `#asset_id` lompat-tab & sorot ke Tab 2 (aman jika ID tidak ada di `submission.assets`), serta tombol `"Coba Analisis AI Ulang"` (`POST /api/submissions/[id]/ai-retry`) khusus status `ai_unavailable` (menangani `429` baik dengan maupun tanpa `Retry-After` header, serta `409`).
     4. `Riwayat Keputusan & Feedback`: Timeline *append-only* `decision_history` lintas versi game + catatan jujur ketersediaan *Community Content Feedback* (`E3-S3`).
   - **Panel Kanan (`lg:col-span-5 min-w-0 lg:sticky lg:top-20 lg:self-start workbench-sticky-panel`) — 5 State Siklus Evaluasi:**
     1. **`Pipeline Processing` (`submitted` | `validation` | `ai_analysis`):** Alert *"Pengajuan sedang diproses sistem pra-analisis AI. Tombol klaim aktif setelah status berubah ke Menunggu Tinjauan atau AI Tidak Tersedia."* + tombol `"Segarkan Status"` (`router.refresh()`); kontrol klaim/penilaian/keputusan terkunci.
     2. **`Unclaimed` (`waiting_for_review` | `ai_unavailable`):** Tombol utama `"Mulai Evaluasi (Klaim)"` (`POST /api/evaluator/reviews/[id]/start`); form assessment & keputusan terkunci eksplisit (`disabled` + alert panduan).
     3. **`Claimed Other` (`under_evaluation` && `evaluation.evaluator_id !== currentUserId`):** Banner read-only terkunci menampilkan nama & username `evaluation.evaluator` tanpa tombol edit/decision.
     4. **`Claimed Self` (`under_evaluation` && `evaluation.evaluator_id === currentUserId`):**
        - *Manual Assessment Form:* `recommended_category_id` (6 kategori IGRS aktif), `assessment_summary`, 8 baris indikator IGRS (`is_present`, `severity`, `evaluator_notes`), tombol `"Simpan Draf Penilaian"` (`PUT /assessment`).
        - *Official Decision Form:* Pilihan keputusan (`approved` | `revision_required` | `rejected`), dropdown `age_category_id` aktif khusus saat `approved` (otomatis dibersihkan ke `null` bila radio digeser ke selain `approved`), alasan wajib trimmed `>= 10` karakter, guard tombol `"Terbitkan Keputusan..."` sebelum membuka `DecisionConfirmModal`: untuk `approved`, wajib `!isAssessmentDirty && isSavedAssessmentComplete(savedEvaluation, indicators)`; untuk `revision_required`/`rejected`, penilaian parsial diperbolehkan.
     5. **`Decided` (`approved` | `revision_required` | `rejected`):** Read-only ringkasan keputusan final + `IgrsAgeBadge` (bila `approved`) + `DecisionHistoryTimeline`.

## 3. Arsitektur BFF, Server Gate & Keamanan
1. **Validasi & Tipe (`frontend/src/types/openapi.d.ts`, `frontend/src/lib/validators/evaluator.ts`):**
   - Tipe diturunkan dari `openapi.d.ts` (`SubmissionResource`, `EvaluationResource`, `RatingDecisionResource`, `EvaluatorQueueItemResource`, `ClassificationCategoryResource`, `AiResultResource`).
   - Zod: `evaluatorQueueQuerySchema` (`per_page` `1..50`), `normalizeQueueSearchParams` (clamping aman SSR `1..50`), `saveAssessmentSchema`, `storeDecisionSchema` (trim `decision_reason` sebelum `.min(10)`, larang `age_category_id` bila `decision !== "approved"`), `parseAiFindings`.
2. **BFF Route Handlers (`frontend/src/app/api/`):**
   - `GET /api/evaluator/queue` -> `GET /api/v1/evaluator/queue` (validasi query `per_page <= 50` -> `422` bila tidak valid)
   - `GET /api/evaluator/reviews/[id]` -> `GET /api/v1/evaluator/reviews/{id}` + `rewriteSubmissionAssetUrls`
   - `POST /api/evaluator/reviews/[id]/start` -> `validateSameOriginMutation(request)` + `POST .../start` + `rewriteSubmissionAssetUrls`
   - `PUT /api/evaluator/reviews/[id]/assessment` -> `validateMutationPayload(request)` + JSON parse guard (`400 INVALID_JSON`) + Zod + `PUT .../assessment`
   - `POST /api/evaluator/reviews/[id]/decision` -> `validateMutationPayload(request)` + JSON parse guard + Zod + `POST .../decision` + `rewriteSubmissionAssetUrls`
   - `POST /api/submissions/[id]/ai-retry` -> `validateSameOriginMutation(request)` + `POST /api/v1/submissions/{id}/ai-retry` + `rewriteSubmissionAssetUrls`
   - Semua rute memvalidasi `^\d+$`, menggunakan `clearCookieOnAuthError: "session_only"`, dan memakai fallback `Object.values(parsed.fieldErrors)[0]?.[0]` untuk pesan error bersarang (`details.0.severity`).
3. **Server State Loaders (`frontend/src/lib/evaluator-server.ts`) & Next.js 16 `<Suspense>`:**
   - Outer page tetap sinkron dan melempar `params`/`searchParams` Promises ke `<Gate>` di dalam `<Suspense>`.
   - `fetchEvaluatorQueuePageState` & `fetchEvaluatorWorkbenchState` menerapkan `rewriteSubmissionAssetUrls` dan hanya mengizinkan role `evaluator`.
4. **Keying Stabil & Modal Pattern:**
   - Key state workbench: `${submission.id}-${submission.status}-${evaluation?.evaluator_id ?? "none"}` (TIDAK bergantung `evaluation?.updated_at`, sehingga simpan assessment tidak mereset `successMsg` maupun draf keputusan di Panel Kanan!).
   - Pembaruan lokal `ai-retry` / `start` / `assessment` / `decision` melakukan merge terarah tanpa menghapus field yang tidak dikembalikan oleh endpoint parsial, ditambah `router.refresh()`.
   - `DecisionConfirmModal` menggunakan pattern kondisional (`if (!isOpen) return null; return <DecisionConfirmModalDialog ... />`) + `useModalDialogA11y`.

## 4. Rencana Pengujian (`/tdd` ➔ `/execute` ➔ `/review`)
- **Unit & Zod (`evaluator-validators.test.ts`):** `saveAssessmentSchema`, `storeDecisionSchema` (trim + larang `age_category_id` saat `revision_required`/`rejected`), `isSavedAssessmentComplete`, `evaluatorQueueQuerySchema` (`per_page` max 50), `parseAiFindings`.
- **BFF Routes (`evaluator-bff-routes.test.ts`):** Numeric `[id]` `400`, CSRF `validateSameOriginMutation` pada bodyless `start`/`ai-retry`, `400 INVALID_JSON` pada `PUT /assessment`, `per_page: 51 -> 422`, `rewriteSubmissionAssetUrls` di `reviews/[id]`/`start`/`decision`/`ai-retry`, relay `409`/`429` dengan `session_only`.
- **Component Tests (`evaluator-queue-panel.test.tsx` & `evaluator-workbench.test.tsx`):** 5 state antrean, pagination/search reset, 5 state Panel Kanan (termasuk `Pipeline Processing` `ai_analysis`), *Regulatory Separation Rule*, lompat-tab bukti AI `#asset_id`, media URL `/api/assets/[id]`, dirty + incomplete indicator guard pada `approved`, `DecisionConfirmModal`, & read-only `Claimed Other`.
- **E2E Multi-Viewport (`e2e/evaluator-workbench.spec.ts` `1280x680` & `375x667`):** Mock Laravel endpoints lengkap (`cover`, `screenshot`, `gameplay_video`, `audio`, `document`), uji non-evaluator `403`, COI `403`, AI retry + Segarkan Status -> Claim -> Inspeksi Video/AI Evidence -> Save Assessment -> Approve `13+` via Modal -> verifikasi timeline & tangkapan layar tanpa overflow horizontal.
