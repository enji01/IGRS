# Tech Spec & UI Contract — Issue #27 (`E2-S4b`)

- **Tiket:** [#27](https://github.com/enji01/IGRS/issues/27) (`E2-S4b` — Frontend Next.js In-App Notification Center, Developer Hub, Submission Tracker UI & BFF Layer)
- **Epik:** `docs/epics/epic-02-notifications-tracker.md` (Fase 2 — menutup Epik `E2-S4`)
- **Branch:** `feature/issue-27-frontend-notifications-tracker`
- **Referensi Aturan:** `PRD.md` (`FR-10`, `FR-12`, `RULE-01`, `RULE-03`, `RULE-07`, `RULE-08`, `RULE-09`, `RULE-10`), `.agents/rules/ARCHITECTURE.md`, `.agents/rules/DESIGN.md`

---

## 1. Keputusan Arsitektur Kunci (`[ADR]` & Saran Mentor)

1. **`[ADR-027-01]` Server-Side Token Isolation & BFF Route Proxy:**
   - Seluruh pemanggilan API Laravel (`/api/v1/notifications*`, `/api/v1/developer/dashboard`, `/api/v1/developer/submissions/{id}/tracker`) melewati Next.js BFF Route Handlers atau Server Component helpers (`developer-server.ts`) dengan `AUTH_COOKIE_NAME` HttpOnly token. Token Sanctum tidak pernah dikirim ke browser.
   - Seluruh BFF route mutasi tanpa request body (`PATCH /api/notifications/[id]/read`, `POST /api/notifications/read-all`) wajib menegakkan `validateSameOriginMutation(request)` (tanpa `parseJsonBody`), validasi parameter `^\d+$`, `relayUpstreamJson(..., { clearCookieOnAuthError: "session_only" })`, dan `noStoreJson`. Route `GET /api/notifications` wajib meneruskan parameter `page`, `unread_only`, dan `per_page`.
   - Payload `data.submission` pada tracker di BFF (`GET /api/developer/submissions/[id]/tracker`) dan Server Component (`fetchDeveloperSubmissionTrackerState`) wajib melewati `rewriteSubmissionAssetUrls(data.submission)` agar seluruh `stream_url` aset privat diarahkan ke `/api/assets/[id]` (`RULE-10`).

2. **`[ADR-027-02]` Client Island `NotificationBell` Responsive di Mobile & Desktop Header:**
   - `SiteHeader.tsx` menggunakan kontainer `max-w-7xl` untuk mencegah overflow pada `1024px–1280px`. `SiteHeaderSession.tsx` mengkonsolidasikan tautan Developer (`Studio Hub` -> `/developer` bila sudah memiliki profil, atau `Studio Developer` -> `/developer/register` bila belum) serta merender `NotificationBell` di wrapper yang tampil pada mobile (`375px`) maupun desktop (`1280px`).
   - Popover `NotificationBell` diposisikan aman terhadap viewport (`fixed inset-x-4 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 max-w-[calc(100vw-2rem)]`) dengan `aria-expanded`, `role="dialog"`, `Escape` untuk menutup, dan ring fokus WCAG AA.
   - Halaman `/dashboard` memuat `NotificationFeedPanel` lengkap (filter `Semua` / `Belum Dibaca`, pagination `page`, tandai baca satuan & massal).

3. **`[ADR-027-03]` Sanitasi `action_url` Anti-Open-Redirect Mengembalikan `string | null`:**
   - Helper bersama di `redirect.ts` (`parseSafeInternalPath`) dipakai ulang untuk membangun `sanitizeNotificationActionUrl(actionUrl): string | null`. Jika `actionUrl` bernilai `null`, kosong, URL eksternal, `//`, backslash, mengandung control char/whitespace/encoding bypass, atau mengarah ke `/api`/`/login`/`/register`/`/verify-email`/`/forgot-password`/`/reset-password`, hasilnya mutlak **`null`** (tanpa fallback ke `/dashboard`) sehingga item notifikasi dirender statis tanpa tautan navigasi.

4. **`[ADR-027-04]` Pemisahan Mutlak `AI Pre-Rating` vs `Official Decision` & Sinkronisasi RBAC (`RULE-01` & `RULE-04`):**
   - `SubmissionTrackerShell` wajib memisahkan blok **Pra-Analisis AI** ke wadah tersendiri dengan banner wajib: *"Hasil Pra-Analisis AI (Internal & Non-Resmi — Bukan Keputusan Klasifikasi Resmi IGRS)"*.
   - **Kepatuhan RBAC Backend (`SubmissionPolicy::retryAi`):** Endpoint `POST /api/v1/submissions/{id}/ai-retry` khusus `admin`/`evaluator` dan menolak Developer dengan `403 AI_RETRY_FORBIDDEN`. Oleh karena itu tracker Developer **tidak** menampilkan tombol *Retry AI*; saat status `ai_unavailable`, tracker menampilkan banner informatif `RULE-04` bahwa pengajuan tetap otomatis diteruskan ke antrean evaluasi manual Evaluator.
   - Blok **Riwayat Keputusan Resmi** memakai ulang `DecisionHistoryTimeline` (`showFeedbackNote={false}`) dan `IgrsAgeBadge`. Tipe TypeScript di `validators/notification.ts` memakai ulang `SubmissionDetail`, `DeveloperGameSummary`, `RatingDecisionItem`, `AiResultItem` (bukan tipe `openapi.d.ts` yang memuat `& Record<string, never>`), serta toleran terhadap `InAppNotificationResource.metadata` berbentuk `Record<string, unknown> | unknown[] | null`.

5. **`[ADR-027-05]` `fetchDeveloperDashboardPageState` Memprioritaskan Guard `profile_archived` & Status Studio Lengkap:**
   - `/developer` memakai `GET /api/v1/developer/dashboard` dan menampilkan seluruh 7 metrik `counts` (`total_games`, `draft_count`, `in_review_count`, `revision_required_count`, `approved_count`, `rejected_count`, `released_count` dengan `tabular-nums`) serta state `error` eksplisit + tombol muat ulang.
   - `DeveloperHubPanel` mengecek `profile_archived === true` **sebelum** `studio_profile === null` agar akun terarsip melihat peringatan status terarsip dan tidak diarahkan ke `/developer/register` (`409 DEVELOPER_PROFILE_ARCHIVED`).

---

## 2. Kontrak UI Overnight (`/prototype` Contract — `DESIGN.md` Light-Only)

- **Mode Tema:** Light-Only (*Civic Tech / Regulatory Slate*): Canvas `--bg-canvas` (`#F8FAFC`), Surface `#FFFFFF` + border `1px solid var(--border-default)`, Brand Primary `#1E3A8A`, teks minimum `14px` fungsional (`12px` badge/mono), angka & timestamp wajib `tabular-nums`.
- **Aturan `Satu Frame/Layar = Satu State`:**
  1. **`NotificationBell` & Popover (`/dashboard` & Header):**
     - *Closed Default:* Tombol bel `min-h-10 min-w-10` (`44px` di mobile) + pill unread badge jika `unreadCount > 0`.
     - *Open Loading:* 3 baris skeleton di dalam popover `w-80 sm:w-96`.
     - *Open Popover Empty:* Pesan `"Belum ada notifikasi"` (atau `"Tidak ada notifikasi belum dibaca"` saat filter aktif).
     - *Open Popover Error:* Banner error netral + tombol `"Muat Ulang"` tanpa membocorkan stack trace.
  2. **Developer Studio Hub (`/developer`):**
     - *Verified Studio Ready:* Kartu status studio + 7 KPI ringkas (`Total Game`, `Draft`, `Dalam Peninjauan`, `Perlu Revisi`, `Disetujui`, `Ditolak`, `Tayang Publik` — `tabular-nums`) + CTA `Ajukan Game Baru` & `Kelola Semua Game` + daftar 5 pengajuan terbaru (`Draft` -> `/developer/submissions/[id]/edit`, non-Draft -> `/developer/submissions/[id]`).
     - *Unregistered / Pending / Rejected / Archived Studio:* Evaluasi `profile_archived === true` terlebih dahulu (pesan studio terarsip tanpa CTA `/developer/register`), barulah unregistered/pending/rejected ke CTA `/developer/register` + KPI bernilai `0` + Empty State daftar pengajuan, serta state `Error` eksplisit dengan tombol muat ulang.
     - *Unauthenticated / Invalid Session:* Redirect aman ke `/login?redirect=/developer` atau `/api/auth/session-clear`.
  3. **Submission Tracker (`/developer/submissions/[id]`):**
     - *Non-Draft Submission (`Submitted` / `Waiting for Review` / `AI Unavailable` / `Under Evaluation` / `Revision Required` / `Approved` / `Rejected`):* Stepper progress workflow + Action Bar kontekstual (`Buat Revisi Baru` jika `revision_required` & studio terverifikasi beserta penanganan error `409`, `Kelola Versi & Rilis` ke `/developer/games/[gameId]/versions`) + Panel `AI Pre-Rating` terpisah + banner informatif `RULE-04` saat `ai_unavailable` (tanpa tombol `ai-retry`) + `DecisionHistoryTimeline` (`showFeedbackNote={false}`) + `AuditTimeline` + Ringkasan Aset Privat (`/api/assets/[id]`) & Deklarasi.
     - *Draft Submission:* Info banner mengarahkan ke `/developer/submissions/[id]/edit` (`Lanjutkan Draft`) agar tidak membingungkan antara mode baca vs edit wizard.
     - *403 / 404 / Error:* Panel `FormAlert` ramah pengguna + tombol kembali ke `/developer/games` (tanpa bocoran ID/trace).
- **Zero Technical Copy Leak & Simulation Disclaimer:** Tidak ada kode internal error mentah di salinan UI (`SQLSTATE`, `UPSTREAM_`, `stack`); tetap menggunakan istilah Indonesia institusional IGRS (`Pra-Analisis AI`, `Keputusan Klasifikasi Resmi`, `Simulasi Sistem Pendukung Berbasis Standar IGRS`).
- **Kontrol `[PROTOTYPE-ONLY]`:** Tidak ada kontrol simulasi/bypass dummy di UI produksi ini; seluruh aksi mutasi (`markRead`, `markAllRead`, `createRevision`) terhubung ke endpoint BFF nyata.

---

## 3. Matriks Rute & Berkas yang Dibuat / Dimodifikasi

| Kategori | Path Berkas | Peran |
| :--- | :--- | :--- |
| Typegen | `frontend/src/types/openapi.d.ts` | Sinkron kontrak OpenAPI v1 terbaru |
| Validators | `frontend/src/lib/validators/notification.ts` *(baru)* | Zod + TypeScript interfaces notifikasi, tracker, dashboard, `sanitizeNotificationActionUrl`, `getNotificationEventMeta` |
| BFF Routes | `frontend/src/app/api/notifications/route.ts` *(baru)* | `GET /api/notifications` (`page`, `unread_only`, `per_page`) |
| BFF Routes | `frontend/src/app/api/notifications/read-all/route.ts` *(baru)* | `POST /api/notifications/read-all` (Same-Origin + no-store) |
| BFF Routes | `frontend/src/app/api/notifications/[id]/read/route.ts` *(baru)* | `PATCH /api/notifications/[id]/read` (Same-Origin + `^\d+$`) |
| BFF Routes | `frontend/src/app/api/developer/dashboard/route.ts` *(baru)* | `GET /api/developer/dashboard` |
| BFF Routes | `frontend/src/app/api/developer/submissions/[id]/tracker/route.ts` *(baru)* | `GET /api/developer/submissions/[id]/tracker` + `rewriteSubmissionAssetUrls` |
| Server Fetchers | `frontend/src/lib/developer-server.ts` | Tambah `fetchDeveloperDashboardPageState` & `fetchDeveloperSubmissionTrackerState` |
| Layout & Nav | `frontend/src/components/layout/SiteHeader.tsx`, `SiteHeaderSession.tsx`, `MobileMenuToggle.tsx` | Lebar `max-w-7xl`, integrasi `NotificationBell` mobile+desktop & konsolidasi tautan `/developer` |
| Notification UI | `frontend/src/components/notifications/NotificationBell.tsx`, `NotificationFeedPanel.tsx` *(baru)* | Popover header + feed inbox lengkap |
| Dashboard Integration | `frontend/src/app/(protected)/dashboard/page.tsx` | Sematkan `NotificationFeedPanel` + pintasan Studio Hub `/developer` |
| Developer Hub & Tracker | `frontend/src/components/developer/DeveloperHubPanel.tsx`, `frontend/src/components/developer/submission/SubmissionTrackerShell.tsx`, `frontend/src/app/(protected)/developer/page.tsx`, `frontend/src/app/(protected)/developer/submissions/[id]/page.tsx` *(baru)* | Halaman `/developer` & `/developer/submissions/[id]` |
| Link Updates | `frontend/src/components/developer/submission/DeveloperGameCard.tsx`, `GameVersionManagerPanel.tsx` | Non-Draft menaut ke `/developer/submissions/[id]` (`Lacak Pengajuan`), Draft tetap ke `/edit` |
| Tests | `frontend/tests/unit/notification-bff-routes.test.ts`, `notification-components.test.tsx`, `developer-hub-tracker.test.tsx` *(baru)* | Full unit + BFF route coverage (`Vitest` + RTL) |

---

## 4. Rencana TDD (`MANDATORY_TEST_SCOPE` — Red-Green-Refactor)
1. **BFF Unit Tests (`notification-bff-routes.test.ts`):**
   - Validasi `401` tanpa token cookie, `403 INVALID_ORIGIN`/`MISSING_ORIGIN` pada `PATCH /read` & `POST /read-all` lintas origin (tanpa mengharuskan JSON body), `400 INVALID_PARAMETER` jika `id` non-digit, `422` pada `unread_only`/`per_page`/`page` tidak valid + penerusan `page`, header `no-store`, dan `rewriteSubmissionAssetUrls(data.submission)` pada `GET /tracker` + cookie clear pada `401`/`ACCOUNT_SUSPENDED`.
2. **Notification UI & Security Tests (`notification-components.test.tsx`):**
   - `sanitizeNotificationActionUrl` menolak `//evil.example`, `https://evil.example`, `/\evil`, `/api/logout` serta input kosong/`null` dan mengembalikan `null` (bukan `/dashboard`).
   - `NotificationBell` memuat unread count, membuka popover saat diklik, menutup saat `Escape`, memanggil `PATCH /api/notifications/[id]/read` & `POST /api/notifications/read-all`.
   - `NotificationFeedPanel` menguji tab filter `Semua` vs `Belum Dibaca`, pagination `page`, empty state, error retry, serta action buttons.
3. **Developer Hub & Tracker Tests (`developer-hub-tracker.test.tsx`):**
   - `DeveloperHubPanel` menampilkan status unregistered/pending/rejected/archived (tanpa CTA daftar)/verified, 7 KPI `tabular-nums`, error state, tautan `Draft` -> `/edit` vs `Submitted` -> `/developer/submissions/[id]`.
   - `SubmissionTrackerShell` menegaskan pemisahan `RULE-01` (banner AI non-resmi terpisah dari `DecisionHistoryTimeline`), masking media privat lewat `/api/assets/[id]`, banner informatif `RULE-04` pada `ai_unavailable` (tanpa tombol retry AI), tombol `Buat Revisi Baru` pada `revision_required`, serta render `audit_timeline` sanitasi.
4. **Tier 1–4 Gates:** ESLint + `tsc --noEmit` + Vitest + `next build` + Playwright E2E/visual verification pada `1280x680` & `375x667`.
