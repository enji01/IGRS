# Tech Spec — Issue #23: Frontend Next.js Version Management, Revision Flow & Release Toggle UI (`E2-S3b`)

## 1. Tujuan & Batas Konteks
Menyediakan antarmuka web Developer Studio lengkap di Next.js App Router beserta BFF Route Handlers yang sinkron dengan kontrak OpenAPI (`docs/api/openapi.json` ➔ `frontend/src/types/openapi.d.ts`) dari `E2-S3a` (#21):
1. Halaman **Manajemen Versi & Publikasi Game** (`/developer/games/[id]/versions`) untuk melihat riwayat lengkap versi & percobaan, meninjau catatan keputusan/revisi Evaluator, mengendalikan status tayang **`Unreleased` vs `Released`** (`RULE-03`), serta membuat versi baru (**`Minor Patch`** vs **`Content Update`**, `RULE-08`).
2. Alur **Pengajuan Perbaikan (`Revision Required`)** langsung dari kartu versi di `/developer/games/[id]/versions` maupun dari banner read-only di *3-Step Submission Wizard* (`/developer/submissions/[id]/edit`), yang memanggil `POST /api/developer/submissions/[id]/revisions` lalu membuka Draft Attempt baru (`N+1`) dengan aset & deklarasi tersalin.
3. Perlindungan *read-only* **Judul Game** pada `WizardStepMetadata` untuk game yang sudah memiliki versi terbit / status `Released` (`RULE-03`) agar URL katalog publik tidak berubah di tengah evaluasi versi baru.
4. Peningkatan `DeveloperGameCard` (`/developer/games`) menampilkan `IgrsAgeBadge`, status publikasi (`Belum Dirilis` / `Tayang Publik`), dan tautan cepat **`Kelola Versi & Rilis`**.

---

## 2. Desain Kontrak UI (/prototype Overnight Mode), BFF & Validator

### 2.1 Kontrak UI (`Satu Frame = Satu State`, `0 Copy Leak`, Paritas Kebijakan)
- **State Rute `/developer/games/[id]/versions` (`<Suspense>`):**
  - `unauthenticated` ➔ redirect `/login?redirect=/developer/games/[id]/versions`
  - `invalid` ➔ redirect `/api/auth/session-clear?...`
  - `no_profile` ➔ banner daftarkan studio `/developer/register`
  - `archived` ➔ peringatan profil studio diarsipkan
  - `forbidden` (`403`) ➔ panel akses ditolak + CTA `/developer/games`
  - `not_found` (`404` / non-numeric ID) ➔ panel game tidak ditemukan + CTA `/developer/games`
  - `error` ➔ `FormAlert` danger + link muat ulang
  - `ready` ➔ render `GameVersionManagerPanel` dengan 3 bagian eksplisit:
    1. **Kartu Kontrol Publikasi & Klasifikasi Resmi:** menampilkan `IgrsAgeBadge` (atau status `Belum Terklasifikasi`), badge status rilis (`Tayang Publik` / `Belum Dirilis`), info versi terbit saat ini (`vX.Y.Z` terpisah tegas dari versi baru yang sedang direview sesuai `RULE-03`), input `Tanggal Rilis (Opsional)` (`YYYY-MM-DD`, **di-omit/tidak dikirim bila kosong** agar Laravel auto-fill tanggal hari ini tetap aktif), dan tombol toggle `Publikasikan ke Katalog` / `Kembalikan ke Unreleased` (terkunci jika `official_age_category === null`, belum ada versi `is_published_version = true`, atau `!isVerifiedDeveloper` `RULE-07`).
    2. **Kartu Buat Versi Baru:**
       - Jika `!isVerifiedDeveloper` (`RULE-07`), tampilkan notice terkunci dengan tautan `/developer/register` dan nonaktifkan form pembuatan versi.
       - Jika masih ada submission non-terminal (`hasActiveNonTerminalSubmission(versions)` di mana **hanya** `approved` & `rejected` yang terminal), tampilkan panel informasi `Pengajuan Versi Aktif Sedang Berjalan` dengan tautan ke pengajuan terkait dan nonaktifkan tombol submit form versi (paritas `409 ACTIVE_SUBMISSION_IN_PROGRESS`).
       - Pilihan `update_type`: `minor_patch` (terkunci beserta penjelas `RULE-08` bila game belum terklasifikasi/belum punya versi terbit; menandakan alur tanpa AI menuju verifikasi ringan Evaluator) vs `content_update` (siklus penuh AI Pre-Rating + Evaluasi Manual).
       - Input `version_number` (`1.0.1`, `2.0.0`), `changelog` (min. 10 karakter), checkbox `clone_latest_assets` (default `true`, menjelaskan bahwa konfirmasi ulang deklarasi di Step 3 tetap diwajibkan).
       - Sukses `201 Created` memanggil `router.push(/developer/submissions/${id}/edit)` dan `router.refresh()`.
    3. **Daftar Riwayat Versi & Percobaan:** urut terbaru di atas, menandai badge `Versi Terbit Publik` (`is_published_version = true`), changelog versi, daftar submission per attempt (`Attempt #N`, `SubmissionStatusBadge`, aset count, status AI Pre-Rating bila ada, catatan keputusan Evaluator dengan `whitespace-pre-wrap`), tautan `Lanjutkan Draft` / `Lihat Pengajuan`, serta tombol **`Buat Draft Perbaikan`** eksklusif pada submission berstatus `revision_required` hanya jika `isVerifiedDeveloper`, tidak ada sibling aktif non-terminal di versi yang sama, dan belum ada child (`!version.submissions.some((s) => s.parent_submission_id === sub.id)`). Seluruh mutasi menangani `401` dengan tautan pemulihan `"Masuk Kembali"`.
- **Wizard & Game Card Enhancements:**
  - `DeveloperGameCard`: tautan `Kelola Versi & Rilis` tetap dirender meski `game.latest_submission` bernilai `null`.
  - `SubmissionWizardShell`: pada `status === "revision_required"` (ketika `isVerifiedDeveloper`), banner menampilkan tombol **`Buat Draft Perbaikan`** (`POST /api/developer/submissions/[id]/revisions` ➔ redirect `/developer/submissions/[newId]/edit`); error `409 REVISION_ALREADY_EXISTS`/`403 DEVELOPER_NOT_VERIFIED` ditampilkan via `FormAlert` tanpa memicu `onLocked()`, dan `401` memicu CTA `"Masuk Kembali"`. Pada `status === "waiting_for_review"` dengan `update_type === "minor_patch"`, banner menjelaskan alur cepat *Minor Patch* (`RULE-08`).
  - `WizardStepMetadata`: input `Judul Game` diberi `readOnly` (menjaga value state agar lolos PATCH & validasi Zod) bila `Boolean(game?.official_age_category) || game?.release_status === "released" || (version?.update_type && version.update_type !== "initial_release")`. Menangani `409 PUBLISHED_GAME_TITLE_LOCKED` sebagai error field/banner tanpa memicu `onLocked()` (`SUBMISSION_LOCKED`).

### 2.2 Layer Validator (`frontend/src/lib/validators/submission.ts`)
- Tambahkan field opsional `official_age_category?: ClassificationCategoryItem | null` pada `DeveloperGameSummary` dan `SubmissionDetail.game_version.game`.
- Tambahkan tipe `DeveloperGameDetail`, `DeveloperVersionSummary`, `DeveloperVersionSubmission`, `DeveloperVersionDecision` sesuai respons `DeveloperGameDetailResource`.
- Tambahkan Zod schema `createGameVersionSchema` & `updateGameReleaseStatusSchema` yang sinkron dengan `StoreGameVersionRequest` & `UpdateGameReleaseStatusRequest` Laravel.
- Tambahkan helper `getVersionUpdateTypeLabel()`, `getReleaseStatusMeta()`, dan `hasActiveNonTerminalSubmission(versions)`.

### 2.3 BFF Route Handlers (`frontend/src/app/api/developer/...`)
Seluruh route handler memakai `AUTH_COOKIE_NAME`, validasi param `/^\d+$/`, `noStoreJson`/`relayUpstreamJson`, serta `validateSameOriginMutation(request)` untuk semua metode mutasi (`POST`/`PATCH`):
1. `GET /api/developer/games/[id]/route.ts` ➔ `GET /api/v1/developer/games/${id}`
2. `POST /api/developer/games/[id]/versions/route.ts` ➔ validasi JSON + `createGameVersionSchema` ➔ `POST /api/v1/developer/games/${id}/versions` + `rewriteSubmissionAssetUrls` pada `payload.data`
3. `PATCH /api/developer/games/[id]/release-status/route.ts` ➔ validasi JSON + `updateGameReleaseStatusSchema` ➔ `PATCH /api/v1/developer/games/${id}/release-status`
4. `POST /api/developer/submissions/[id]/revisions/route.ts` ➔ bodyless same-origin POST ➔ `POST /api/v1/developer/submissions/${id}/revisions` + `rewriteSubmissionAssetUrls` pada `payload.data`

---

## 3. Peta Berkas & Pengujian
- **Types & Validators:** `frontend/src/types/openapi.d.ts`, `frontend/src/lib/validators/submission.ts`, `frontend/src/lib/developer-server.ts`
- **BFF Routes:**
  - `frontend/src/app/api/developer/games/[id]/route.ts`
  - `frontend/src/app/api/developer/games/[id]/versions/route.ts`
  - `frontend/src/app/api/developer/games/[id]/release-status/route.ts`
  - `frontend/src/app/api/developer/submissions/[id]/revisions/route.ts`
- **Pages & Components:**
  - `frontend/src/app/(protected)/developer/games/[id]/versions/page.tsx`
  - `frontend/src/components/developer/submission/GameVersionManagerPanel.tsx`
  - `frontend/src/components/developer/submission/DeveloperGameCard.tsx`
  - `frontend/src/components/developer/submission/SubmissionWizardShell.tsx`
  - `frontend/src/components/developer/submission/WizardStepMetadata.tsx`
- **Test & E2E:**
  - `frontend/tests/unit/version-revision-validators.test.ts`
  - `frontend/tests/unit/version-revision-bff-routes.test.ts`
  - `frontend/tests/unit/version-manager-panel.test.tsx`
  - `frontend/e2e/version-revision.spec.ts` & `frontend/e2e/mock-laravel-server.mjs`
