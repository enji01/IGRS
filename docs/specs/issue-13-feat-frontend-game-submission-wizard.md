# [TECH SPEC] [FEAT] Issue #13: Next.js Developer Games List, 3-Step Submission Wizard & Private Asset Proxy (E1-S4b)
- **Target GitHub Issue:** #13
- **Branch Terkait:** `feature/issue-13-frontend-game-submission-wizard`
- **Traceability (`PRD.md`):** `[Covers: FR-05, FR-06, RULE-07, RULE-09, RULE-10, RULE-11, RULE-12, UJ-1]`
- **Prasasti Epik:** `docs/epics/epic-01-game-submission.md` (Fase 2: `E1-S4b`)
- **Arsip Permanen:** `docs/specs/issue-13-feat-frontend-game-submission-wizard.md`
- **Status Spec:** 🟢 `CLEAN` *(Tervalidasi Adversarial Plan Review 3-Lensa: C1–C5, W1 Opsi A, W2–W3, N1 Opsi B, N2)*

---

## 1. Konsensus Arsitektur & Keputusan Desain (`/design-review #13` + Triase Adversarial Review)
1. **Navigasi 3-Rute Terpisah (`Satu Frame = Satu State` + Next.js 16 `<Suspense>` Boundary):**
   - Seluruh 3 halaman terproteksi (`/developer/games`, `/developer/games/new`, `/developer/submissions/[id]/edit`) membungkus pemanggilan `cookies()` & API dinamis di dalam `<Suspense>` (selaras `next.config.ts` `cacheComponents: true`).
   - `/developer/games`: Halaman indeks studio (daftar game `{ data, links, meta }` + filter `status` — `"all"` tidak dikirim ke backend — + paginasi dengan *clamp* ke `page - 1` saat item terakhir di halaman `> 1` dihapus + `DeleteDraftModal` *conditional unmount*).
   - **Guard Profil Studio (`C3`):** Baik `/developer/games` maupun `/developer/games/new` wajib memeriksa `GET /api/v1/developer/profile` lebih dulu di `developer-server.ts` (membedakan `404 not_found` vs `409 DEVELOPER_PROFILE_ARCHIVED` vs `200`), karena `/api/v1/developer/games` mengembalikan `200 data: []` dan `/auth/me` mengembalikan `developer_profile: null` untuk keduanya. Bila `not_found`/`archived`, `/developer/games` menampilkan panel ajakan ke `/developer/register` dan `/developer/games/new` memblokir form pembuatan draft.
   - `/developer/submissions/[id]/edit`: *3-Step Submission Wizard* dengan SSR prefetch (`taxonomies` + `submission` + `developerProfile` + `user.roles`), mendukung `?step=1|2|3` dan mode baca-saja otomatis saat `submission.status !== 'draft'` (termasuk saat menerima `409 SUBMISSION_LOCKED` / `INVALID_STATUS_TRANSITION` lewat `router.refresh()`).
   - **Visibilitas Navbar (`N1` Opsi B):** Tautan `Pengajuan Game` (`/developer/games`) di `SiteHeaderSession` & `MobileMenuToggle` hanya ditampilkan jika `Boolean(user.developer_profile)` (menjaga navbar *Player* murni tetap bersih, sementara `dashboard/page.tsx` memperbarui teks placeholder usang).

2. **Keamanan BFF Multipart (`W1` Opsi A), JSON/Bodyless Routes (`C5`), & Private Asset Proxy (`C1`, `C4`):**
   - **Laravel Client (`laravel-client.ts`):** Menambahkan `callLaravelMultipartApi()` (`FormData` tanpa manual `Content-Type`, timeout `60_000 ms`, sanitasi `5xx`/HTML `post_max_size` -> `502`/`504`, `Retry-After` forwarding) dan `fetchLaravelAssetStream()` (propagasi `request.signal`, validasi header `Range` regex `^bytes=\d*-\d*$`, timeout `30_000 ms`).
   - **BFF `POST /api/developer/submissions/[id]/assets` (`C2`, `W1` Opsi A):** Memeriksa `validateSameOriginMutation(request)`, `^\d+$` param guard (`400 INVALID_PARAMETER`), `AUTH_COOKIE_NAME` cookie (`401`), `Content-Type: multipart/form-data` (`415`), batas `Content-Length <= 52 MB` (`413`) sebelum `try { await request.formData(); } catch` (`400`), memvalidasi `asset_type`, `sort_order`, dan ukuran/MIME/ekstensi per tipe (termasuk alias audio browser `audio/mp3`, `audio/x-wav`, `audio/wave`, `application/ogg`, serta fallback ekstensi bila `file.type === ""`), membangun ulang `FormData` bersih hanya dengan field sah, dan me-relay via `relayUpstreamJson(..., { clearCookieOnAuthError: "session_only" })` (termasuk menangani `413` Laravel).
   - **BFF `GET /api/assets/[id]` (`C1`, `C4`):**
     - Memvalidasi `^\d+$` (`400`), membaca cookie `HttpOnly` (`401`), memvalidasi header `Range` bila ada (`416` jika format tak valid), dan memanggil `fetchLaravelAssetStream()`.
     - Jika status upstream bukan `200`/`206` (`401`, `403`, `404`, `416`, `429`, `5xx`), **DILARANG** stream dengan `Content-Disposition: inline`; parse error JSON dan relay via `relayUpstreamJson(..., { clearCookieOnAuthError: "session_only" })` (`416` meneruskan `Content-Range` bila tersedia).
     - Jika status `200`/`206`, cek MIME terhadap allowlist ketat (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`, `video/mp4`, `video/webm`, `audio/mpeg`, `audio/ogg`, `application/ogg`, `audio/wav`, `audio/x-wav`). Jika di luar allowlist (mis. `text/html` / `image/svg+xml`), paksa `Content-Type: application/octet-stream` + `Content-Disposition: attachment`. Jika sah, kirim `Content-Disposition: inline`, `Content-Security-Policy: default-src 'none'`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store, must-revalidate`, `Pragma: no-cache`, dan `Vary: Cookie`.
     - **Rewriting `stream_url` (`C4`):** Baik loader server (`developer-server.ts`) maupun BFF JSON (`GET/PATCH /api/developer/submissions/[id]`, `POST .../assets`, `POST .../submit`) wajib menimpa `asset.stream_url` menjadi `/api/assets/${asset.id}` agar origin Laravel tidak pernah bocor ke DOM.
   - **Kontrak OpenAPI Bodyless & Validasi (`C5`):**
     - `POST /api/developer/submissions/[id]/submit` dan kedua rute `DELETE` memanggil `validateSameOriginMutation(request)` **tanpa** `parseJsonBody()`.
     - `PATCH /api/developer/submissions/[id]` menolak payload kosong `{}` serta `version_number: null | ""`.
     - `PUT /api/developer/submissions/[id]/declaration` menjalankan *full-sync* seluruh indikator aktif (`is_present: true` mewajibkan `severity !== 'none'`; `confirmed_accurate: true` mewajibkan seluruh indikator aktif tercakup), dengan `default_min_age_category` nullable.

3. **Sinkronisasi Kebijakan `RULE-07`, `RULE-10`, Modal A11y (`W2`), & Mobile `375px` (`N2`):**
   - Step 3 mengunci tombol `Submit` apabila `verification_status !== 'verified'` **atau** `!userRoles.includes('developer')` **atau** kelengkapan minimum (`genre_ids`, `platform_ids`, `assets` [cover], `screenshots`, `declaration` terkonfirmasi) belum lengkap, serta merender pemetaan error `422` per key Laravel (`assets`, `screenshots`, `genre_ids`, `platform_ids`, `declaration`).
   - `DeleteDraftModal` dan `SubmitConfirmationModal` menerapkan `suppressReturnFocusRef` + transfer fokus aman ke banner alert halaman pasca-sukses (selaras `RejectDeveloperModal.tsx`), memblokir `Escape` saat request berjalan, dan memakai lock in-flight per tipe aset pada `WizardStepAssets` agar tidak memicu race `409 ASSET_LIMIT_REACHED`.

---

## 2. 🎨 Kontrak Antarmuka & Manifest (`/prototype` Mode Overnight)
- **Visual System (`DESIGN.md` — Light-Only Civic Tech / Regulatory Slate):**
  - Canvas `#F8FAFC` (`bg-canvas`), Kartu `#FFFFFF` (`bg-surface border border-border-default rounded-xl shadow-xs`), Primary CTA `#1E3A8A` (`bg-brand-primary text-white hover:bg-brand-hover min-h-11 sm:min-h-10 rounded-lg`), angka/kuota/versi/ukuran memakai `font-mono tabular-nums`.
  - Media preview cover/screenshot memakai `max-h-56 w-auto max-w-full object-contain rounded-lg border border-border-default bg-subtle`; video preview memakai `aspect-video max-h-64 w-full rounded-lg bg-black`; seluruh preview mengakses `/api/assets/[id]`.
- **Konstanta Kebijakan Terrekonsiliasi (`🟢 Verified` Backend Issue #11):**
  - `cover`: max `1`, `JPEG/PNG/WEBP` (tanpa SVG), `<= 5 MB`
  - `screenshot`: max `10`, `JPEG/PNG/WEBP` (tanpa SVG), `<= 5 MB`
  - `document`: max `3`, `PDF`, `<= 10 MB`
  - `gameplay_video`, `story_video`, `trailer`: masing-masing max `2`, `MP4/WEBM`, `<= 50 MB`
  - `audio`: max `3`, `MP3/OGG/WAV`, `<= 15 MB`
- **Prototype Status:** `✅ VISUAL CONTRACT: PASS (Overnight Mode — Spec Clean & Reconciled)`

---

## 3. Peta Berkas Terdampak (*Blast Radius*)
### A. Eksisting yang Dimodifikasi
- `frontend/src/types/openapi.d.ts` — Sinkron dengan `docs/api/openapi.json`.
- `frontend/src/lib/laravel-client.ts` — Tambahkan `callLaravelMultipartApi` dan `fetchLaravelAssetStream`.
- `frontend/src/lib/developer-server.ts` — Tambahkan `fetchDeveloperGamesPageState`, `fetchSubmissionNewPageState`, `fetchSubmissionWizardState` dengan pengecekan `GET /api/v1/developer/profile` (`C3`) dan sanitasi `stream_url` (`C4`).
- `frontend/src/components/layout/SiteHeaderSession.tsx` & `MobileMenuToggle.tsx` — Tampilkan tautan `/developer/games` khusus pengguna yang memiliki `developer_profile` (`N1` Opsi B).
- `frontend/src/app/(protected)/dashboard/page.tsx` — Tambahkan CTA menuju `/developer/games` & perbarui teks placeholder usang (`W3`).
- `frontend/e2e/mock-laravel-server.mjs` — Tambahkan stateful endpoints `/api/v1/developer/taxonomies`, `/api/v1/developer/games`, `/api/v1/developer/submissions/*` (dengan `new Response(buf, { headers: req.headers }).formData()`), dan `/api/v1/assets/{id}` (`200`/`206 Range` slicing).

### B. Baru yang Dibuat
- **Validators & Helpers:** `frontend/src/lib/validators/submission.ts`
- **BFF Route Handlers:**
  - `frontend/src/app/api/developer/taxonomies/route.ts`
  - `frontend/src/app/api/developer/games/route.ts`
  - `frontend/src/app/api/developer/submissions/[id]/route.ts`
  - `frontend/src/app/api/developer/submissions/[id]/assets/route.ts`
  - `frontend/src/app/api/developer/submissions/[id]/assets/[assetId]/route.ts`
  - `frontend/src/app/api/developer/submissions/[id]/declaration/route.ts`
  - `frontend/src/app/api/developer/submissions/[id]/submit/route.ts`
  - `frontend/src/app/api/assets/[id]/route.ts`
- **Protected Pages (`<Suspense>` wrapped):**
  - `frontend/src/app/(protected)/developer/games/page.tsx`
  - `frontend/src/app/(protected)/developer/games/new/page.tsx`
  - `frontend/src/app/(protected)/developer/submissions/[id]/edit/page.tsx`
- **Modular UI Components (`< 200` lines each):**
  - `frontend/src/components/developer/submission/SubmissionStatusBadge.tsx`
  - `frontend/src/components/developer/submission/DeleteDraftModal.tsx`
  - `frontend/src/components/developer/submission/DeveloperGamesPanel.tsx`
  - `frontend/src/components/developer/submission/WizardStepMetadata.tsx`
  - `frontend/src/components/developer/submission/WizardStepAssets.tsx`
  - `frontend/src/components/developer/submission/WizardStepDeclaration.tsx`
  - `frontend/src/components/developer/submission/SubmitConfirmationModal.tsx`
  - `frontend/src/components/developer/submission/SubmissionWizardShell.tsx`
- **Tests:**
  - `frontend/tests/unit/submission-validators.test.ts`
  - `frontend/tests/unit/submission-bff-routes.test.ts`
  - `frontend/tests/unit/developer-games-panel.test.tsx`
  - `frontend/tests/unit/submission-wizard.test.tsx`
  - `frontend/e2e/game-submission.spec.ts`
