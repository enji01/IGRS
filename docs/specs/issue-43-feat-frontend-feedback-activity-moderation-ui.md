# Tech Spec (`Issue #43` / `E3-S3b`): Frontend `/games/[slug]/feedback`, Player Activity Hub (`/dashboard`), Evaluator Feedback (`/evaluator`), & Admin Reports (`/admin/reports`)

> **Kontrak Rujukan:** `docs/api/openapi.json`, `frontend/src/types/openapi.d.ts`, `PRD.md` (`FR-12`, `FR-17`, `UJ-4`, `UJ-5`, `RULE-01`, `RULE-03`, `RULE-06`, `RULE-11`), `.agents/rules/DESIGN.md`.

---

## 1. Keputusan Arsitektur (Otonom — Selaras Saran Mentor & Guardrails Next.js 16)
1. **`[ADR-01]` Kepatuhan `CacheComponents: true` & Anti-Oracle Routing:**
   - **Halaman `/games/[slug]/feedback` (`page.tsx`):** Menerima `params: Promise<{ slug: string }>` & `searchParams: Promise<Record<string, string | string[] | undefined>>` di dalam `<Suspense>`. Server helper `fetchFeedbackPageState(slug, rawSearchParams)` memanggil `await connection()` dan `isValidPublicGameSlug(slug)` (`^[a-z0-9-]{1,220}$`).
   - Selalu memeriksa visibilitas game rilis via `GET /api/v1/public/games/${slug}` (bersamaan `Promise.all` jika token tersedia, atau terlebih dahulu bagi guest):
     - Jika tidak valid atau `404 PUBLIC_GAME_NOT_FOUND` (termasuk saat cookie kadaluarsa/suspended pada game `Unreleased`), wajib memanggil `notFound()`.
     - Jika gangguan upstream non-404 (`5xx`/timeout), merender panel `unavailable` dengan tombol muat ulang (tidak mengalihkan guest ke `/login`).
     - Guest tervalidasi pada game rilis diarahkan ke `/login?redirect=${encodeURIComponent(canonicalTarget)}` (menjaga `?tab=report&target=review&ratingId=<id>` yang sudah disanitasi); error sesi `401`/`403` (`isSessionInvalidationCode`) diarahkan ke `/api/auth/session-clear?redirect=${encodeURIComponent(canonicalTarget)}&reason=${reason}`.
   - Mendukung deep-link `?tab=report&target=review&ratingId=<id>` (`ratingId` `/^\d+$/` safe int >= 1) dengan label fallback `Ulasan Terpilih #<id>` bila `ratingId` tidak berada dalam top-25 `recent_reviews` (`review_body !== null`).
2. **`[ADR-02]` 8 Rute BFF Next.js Ketat, Anti-Oracle & `"session_only"`:**
   - Rute mutasi path-ID (`PATCH /api/evaluator/content-feedbacks/[id]`, `PATCH /api/admin/reports/[id]`) menjalankan `validateSameOriginMutation(request)` lebih dulu sebelum memvalidasi integer path ID (`/^\d+$/ && id === String(parsedId)`).
   - Validasi Zod selaras ketat dengan Laravel:
     - `storeContentFeedbackSchema`: `.trim()` `description` (`10..2000`), trim `"" -> null` untuk `evidence_note` & `suggested_severity`.
     - `storeCommunityReportSchema`: `.trim()` `description` (`10..2000`), wajib `target_id >= 1` saat `target_type === "community_rating"`.
     - `updateContentFeedbackStatusSchema`: `resolution_notes` (`"" -> null`, `5..2000` wajib untuk `actioned|dismissed`, `3..2000` jika diisi pada `reviewed`).
     - `resolveCommunityReportSchema`: `remove_reported_review: true` sah bila `status === "resolved"` dan `action_taken` kosong/`null` atau `"review_removed"`; `action_taken: "review_removed"` wajib `remove_reported_review: true`; `action_taken: "warning_issued"` wajib `status === "resolved"`; `resolution_notes` (`5..2000` wajib untuk `resolved|dismissed`, `3..2000` jika diisi pada `in_review`).
   - Seluruh endpoint BFF/SSR membuang URL `links`/`meta.path`/`meta.links` (termasuk `/api/evaluator/content-feedbacks`) serta menjalankan `sanitizeAvatarUrl` / `sanitizeCommunityRatingItem` atas `reported_rating` dan `recent_reviews`, dengan `clearCookieOnAuthError: "session_only"`.
3. **`[ADR-03]` Integrasi 4 Peran Terpadu & Grace Degradation:**
   - **`/games/[slug]`:** `GameDetailView` menautkan `/games/${slug}/feedback`; `CommunityRatingSection` menaruh `Laporkan Ulasan` di footer card (disembunyikan pada ulasan milik sendiri `ratingState.status === "resolved" && ratingState.rating?.id === item.id`).
   - **`/dashboard`:** `fetchPlayerActivityOverview()` menurunkan gangguan upstream ke error lokal panel `PlayerActivityPanel` agar `/dashboard` tetap tampil penuh.
   - **`/evaluator` & `/admin/reports`:** Seluruh `cookies()`/`connection()`/`searchParams` berada dalam `<Suspense>`, menonaktifkan aksi transisi yang tidak valid (`reviewed -> reviewed`, `in_review -> in_review`, terminal states), serta memetakan 5 `event_type` notifikasi baru di `notification.ts`.

---

## 2. Overnight UI Contract (`Satu Blok = Satu State`, `0 Copy Leak`, `DESIGN.md`)
- **`min-w-0` & `break-words`:** Seluruh kartu, deskripsi, catatan resolusi, dan isi ulasan terlapor di `/games/[slug]/feedback`, `/dashboard`, `/evaluator`, dan `/admin/reports` menggunakan `min-w-0` dan `break-words` agar bebas horizontal overflow pada `375x667`.
- **Tap Targets & A11y:** Semua tombol, tautan aksi, & radio tab memiliki minimal tinggi `min-h-11 sm:min-h-10` dan ring `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary`. Seluruh badge jumlah/tanggal memakai `tabular-nums`.
- **Zero Technical Copy Leak:** Pesan 403/409/422 dipetakan ke copy bahasa Indonesia yang ramah dan presisi tanpa menyingkap nama kolom/tabel/endpoint backend.
- **`Public`/`Protected` Navigation Safety:** Memperbarui mock handler di `frontend/e2e/mock-laravel-server.mjs` + menambahkan `frontend/e2e/community-feedback-moderation.spec.ts` untuk `desktop-1280x680` & `mobile-375x667`.

---

## 3. Rencana Berkas
- **Validators & Server:** `frontend/src/types/openapi.d.ts`, `frontend/src/lib/validators/community-feedback.ts`, `frontend/src/lib/{public-server,evaluator-server,admin-server}.ts`
- **BFF Routes (8 files):** `frontend/src/app/api/{games/[slug]/feedback-context,games/[slug]/content-feedback,games/[slug]/reports,player/activity,evaluator/content-feedbacks,evaluator/content-feedbacks/[id],admin/reports,admin/reports/[id]}/route.ts`
- **Components & Pages:** `frontend/src/components/community/{GameFeedbackHub,PlayerActivityPanel}.tsx`, `frontend/src/components/evaluator/{EvaluatorContentFeedbackPanel,EvaluatorQueuePanel}.tsx`, `frontend/src/components/admin/{AdminNavTabs,AdminReportsPanel}.tsx`, `frontend/src/components/public/{GameDetailView,CommunityRatingSection}.tsx`, `frontend/src/app/games/[slug]/feedback/page.tsx`, `frontend/src/app/(protected)/{dashboard/page.tsx,evaluator/page.tsx,admin/reports/page.tsx}`
- **Tests & E2E:** `frontend/tests/unit/{community-feedback-bff-routes.test.ts,community-feedback-moderation-ui.test.tsx}`, `frontend/e2e/{mock-laravel-server.mjs,community-feedback-moderation.spec.ts}`
