# [TECH SPEC] [FEAT] Issue #9: Next.js Developer Studio Registration, Admin Verification Queue & BFF Layer (E1-S3b)
- **Target GitHub Issue:** #9
- **Branch Terkait:** `feature/issue-9-frontend-developer-verification-ui`
- **Traceability (`PRD.md`):** `[Covers: FR-04, RULE-05, RULE-07, RULE-12, UJ-1, UJ-5]` & `DESIGN.md`
- **Prasasti Epik:** `docs/epics/epic-01-developer-verification.md` (Fase 2: `E1-S3b` — melengkapi `E1-S3a` Issue #7 untuk menutup induk `E1-S3`)
- **Arsip Permanen:** `docs/specs/issue-09-feat-frontend-developer-verification-ui.md`
- **Status Spec:** 🟢 `CLEAN` *(Adversarial Plan Review 3-Lensa selesai; seluruh 7 temuan deterministik `[#1–#7]` ditambal & keputusan `8A` dikunci bersama Developer)*

---

## 1. Ringkasan Konsensus & Tujuan Teknis
Tiket Fase 2 (`E1-S3b`) ini membangun antarmuka web Next.js App Router (`16.5.1`) dan lapisan *Backend-for-Frontend* (BFF) di atas kontrak `docs/api/openapi.json` hasil `E1-S3a` (Issue #7) untuk **pendaftaran & pembaruan profil studio developer** (`/developer/register`), **antrean verifikasi studio oleh Administrator** (`/admin/developers`), serta **navigasi role-aware** pada header dan `/dashboard`.

### Keputusan Arsitektur Terkunci (`/design-review #9` + `/plan #9` Adversarial Gate)
1. **Hybrid SSR `<Suspense>` Prefetch + RBAC `admin` Guard (`1A`, `[#4]`, `[#7]`):**
   - Halaman `/developer/register` dan `/admin/developers` memakai Async Server Gate di dalam `<Suspense fallback={<Skeleton />}>` agar patuh terhadap `cacheComponents: true` di `frontend/next.config.ts`.
   - Helper server `frontend/src/lib/developer-server.ts` memanggil `getCurrentUserSession()` dan membaca cookie `AUTH_COOKIE_NAME` melalui `await cookies()` (tanpa mengubah signature `SessionLookupResult` di `session.ts`) untuk melakukan prefetch data awal:
     - `/developer/register`: memetakan respons `GET /api/v1/developer/profile` ke 4 state diskriminan: `ready` (profil ada), `not_found` (`404 DEVELOPER_PROFILE_NOT_FOUND`), `archived` (`409 DEVELOPER_PROFILE_ARCHIVED`), atau `error` (`5xx`/timeout), sementara `401` dan `403` (`ACCOUNT_SUSPENDED` / `EMAIL_NOT_VERIFIED` / `ACCOUNT_UNAVAILABLE`) diarahkan ke `/api/auth/session-clear`.
     - `/admin/developers`: memeriksa kepemilikan role `admin` (`(session.user.roles ?? []).some((r) => r.slug.toLowerCase() === "admin")`) **di server sebelum memanggil API antrean**. Non-Admin langsung menerima tampilan `403 Akses Terbatas` tanpa kebocoran markup maupun data antrean. Jika token ada lalu Laravel mengembalikan `403 FORBIDDEN_ROLE` (mis. role `admin` baru saja dicabut), `developer-server.ts` tetap memetakan ke state **`forbidden` (`403 Akses Terbatas`)** dan **tidak** me-redirect ke `/api/auth/session-clear`; hanya `401` atau `403` invalidasi akun (`ACCOUNT_SUSPENDED`/`EMAIL_NOT_VERIFIED`) yang diarahkan ke `session-clear`. Untuk Admin valid, server mem-prefetch halaman awal antrean `Pending` (`GET /api/v1/admin/developers`).
2. **Kontrak BFF Proxy, Selective Cookie Clearing `403`, & Guard Query/Param `[id]` (`2A`, `[#2]`, `[#4]`, `[#7]`):**
   - Memperbarui `relayUpstreamJson()` di `frontend/src/lib/bff-security.ts` agar opsi `clearCookieOnAuthError` mendukung mode `"session_only"` selain `boolean` (kompatibel penuh dengan auth/profile eksisting): pada mode `"session_only"`, cookie `igrs_auth_token` hanya dihapus untuk `401` atau `403` dengan kode invalidasi sesi (`ACCOUNT_SUSPENDED`, `EMAIL_NOT_VERIFIED`, `ACCOUNT_UNAVAILABLE`), sedangkan `403 FORBIDDEN_ROLE` dan `403 SELF_VERIFICATION_FORBIDDEN` mempertahankan cookie sesi aktif dan meneruskan JSON error ke UI.
   - Seluruh 5 BFF handler (`GET/POST/PATCH /api/developer/profile` dan `GET/PATCH /api/admin/developers*`) wajib menerapkan `{ clearCookieOnAuthError: "session_only" }`, `Cache-Control: no-store`, serta meneruskan `Retry-After` pada `429`.
   - Route Handler `PATCH /api/admin/developers/[id]/verification` wajib melakukan `const { id } = await context.params;` (kontrak Next.js `16.5.1`) dan memvalidasi `id` cocok dengan `/^\d+$/` (tolak `400 INVALID_PARAMETER` sebelum menyentuh URL upstream).
   - Route Handler `GET /api/admin/developers` memvalidasi `verification_status` (`pending|verified|rejected|all`), `search` (`<= 100` char), `per_page` (`1..100`), dan `page` (`>= 1`) memakai `z.preprocess` agar `null` atau `""` menjadi `undefined` (mencegah jebakan `Number(null) === 0` / `Number("") === 0` pada `z.coerce.number()`), lalu mem-forward parameter non-kosong via `URLSearchParams`.
3. **Sanitasi `website_url`, Sinkronisasi OpenAPI/Zod Non-Union, & Form 4-Mode (`3A`, `[#1]`, `[#2]`, `[#3]`, `[#5]`):**
   - Menjalankan `npm run generate:types` untuk menyelaraskan `frontend/src/types/openapi.d.ts` dengan `docs/api/openapi.json` (`DeveloperProfileResource`, `StoreDeveloperProfileRequest`, `UpdateDeveloperProfileRequest`, `VerifyDeveloperProfileRequest`, serta path `/v1/developer/profile` dan `/v1/admin/developers*`). Pada `validators/developer.ts`, deklarasikan tipe query antrean admin dengan menambahkan `page?: number` di atas tipe OpenAPI yang digenerate (karena Laravel `->paginate()` membaca `?page` meskipun tidak tercantum di `openapi.json`).
   - Membuat `sanitizeExternalHttpUrl()` di `frontend/src/lib/external-url.ts` (hanya izinkan protokol `http:`/`https:`, tolak control chars & `username`/`password`, batas `<= 255` karakter). Setiap `<a href>` ter-sanitasi untuk `website_url` **WAJIB** menggunakan **`target="_blank" rel="noopener noreferrer"`** (mencegah *reverse tabnabbing*); nilai tidak lolos dirender sebagai teks non-klik yang aman.
   - `frontend/src/lib/validators/developer.ts` memisahkan:
     1. `developerProfileSubmissionSchema`: skema penuh untuk `POST` (`Register`) dan form client mode `Rejected` (`Resubmit`), dengan `z.preprocess` `"" -> null` pada `website_url`, `contact_phone`, dan `supporting_document_note`.
     2. `developerVerifiedContactsSchema`: skema form client mode `Verified` yang **hanya** mengirim `website_url`, `contact_email`, `contact_phone`, dan `supporting_document_note`.
     3. `developerProfileUpdateBffSchema`: **satu skema objek non-union** untuk `PATCH /api/developer/profile` di BFF yang selaras dengan `UpdateDeveloperProfileRequest.php`—seluruh 6 field memakai `.optional()` dengan aturan penuh saat hadir (tanpa *silent unknown-key stripping* pada `studio_name`/`country`), `z.preprocess` `"" -> null` untuk 3 field opsional nullable, serta `.refine()` memastikan minimal 1 field dikirim.
   - Pada UI `DeveloperRegistrationPanel`, input `studio_name` & `country` memakai `readOnly` + `focus-visible:ring-2` saat `Verified` (tetap *focusable*), semua kontrol terkunci saat `Pending`, dan pada sukses `POST`/`PATCH` (termasuk mode `Verified`) client langsung memperbarui state lokal (`setProfile(payload.data)`) sambil memanggil `router.refresh()`.
4. **Antrean Admin Interaktif, *Conditional Unmount* Modal, & *Preventive Self-Disable* (`4A`, `[#3]`, `[#6]`):**
   - `AdminDeveloperQueuePanel` menjaga state client (`items`, `meta`, `statusFilter`, `search`, `page`) **terisolasi dari prop `initialQueue` setelah mount** (sehingga `router.refresh()` tidak pernah menimpa filter/halaman aktif ke `pending` halaman 1). Pengambilan data `GET /api/admin/developers` memakai `AbortController` untuk mencegah *race condition* antar ketikan/tab filter.
   - Saat mutasi `Approve`/`Reject` berjalan (`mutatingId`), seluruh tombol aksi pada baris terkait serta kontrol ganti tab filter & pagination dinonaktifkan (`disabled`) untuk mencegah *double-action* / `409`. Ketika `PATCH 200` sukses: langsung keluarkan/perbarui item dari state lokal sebelum/terlepas dari refetch; jalankan decrement `page > 1` **hanya jika `statusFilter !== "all"`** (ditambah *clamp* ke `meta.last_page` bila `data.length === 0`); jika refetch `GET` gagal setelah `PATCH 200`, tampilkan alert retry non-destruktif tanpa memunculkan kembali item yang sudah diputus.
   - Baris dengan `profile.user_id === currentAdminId` menonaktifkan tombol *Setujui* & *Tolak* secara preventif beserta teks *"Butuh verifikasi Admin lain"*.
   - `RejectDeveloperModal` dirender secara *conditional unmount* (`{rejectTarget ? <RejectDeveloperModal ... /> : null}`), memakai `role="dialog" aria-modal="true" aria-labelledby`, auto-focus pada textarea alasan, mengembalikan fokus ke tombol pemicu saat tutup/batal, memvalidasi & menampilkan counter berdasarkan **`.trim().length >= 10`** (maks `1000`), menutup via `Escape`/backdrop saat tidak submitting, dan merender error inline di dalam modal.
   - Seluruh relasi nullable (`profile.user?.full_name`, `profile.verifier?.full_name`) wajib diakses memakai *optional chaining* dengan fallback aman, serta teks catatan panjang (`supporting_document_note`, `rejection_reason`, `website_url`) dibungkus `break-words`.
5. **Navigasi Role-Aware (`8A`) & Piramida Tes (`5A`):**
   - `SiteHeaderSession` menghitung boolean `isAdmin` di server, meneruskannya ke `MobileMenuToggle`, dan menaikkan breakpoint menu desktop (`hidden lg:flex`) serta drawer mobile (`lg:hidden`) dari `sm:` ke **`lg:` (`1024px`)** agar baris header `SiteHeader` tetap lega di tablet `640px–1023px` maupun desktop `1280x680` tanpa menyentuh `SiteHeader.tsx`.
   - Kartu `"Profil Studio Developer"` di `dashboard/page.tsx` disambungkan langsung ke `/developer/register` (lencana status + CTA kontekstual) dan pintasan `/admin/developers` untuk `isAdmin`.
   - `frontend/e2e/mock-laravel-server.mjs` diperluas secara *stateful* (seed `admin@example.com`, studio milik admin sendiri untuk uji *self-disable*, serta endpoint `/v1/developer/profile` & `/v1/admin/developers*`) untuk Playwright E2E di `1280x680` dan `375x667`.

---

## 🎨 Kontrak Antarmuka (Input Wajib untuk `/prototype` & Visual Contract Gate)

1. **Daftar Field Data yang Sah Tampil:**
   - **`/developer/register` (`DeveloperRegistrationPanel`):**
     - Input Form: `studio_name` (`text`, 2–150 char), `country` (`text`, 2–100 char), `website_url` (`url`, opsional max 255 char), `contact_email` (`email`, max 255 char), `contact_phone` (`text`, opsional max 50 char), `supporting_document_note` (`textarea`, opsional max 2000 char).
     - Status Card Metadata: lencana `verification_status` (`Pending`, `Verified`, `Rejected`), `verified_at` (`tabular-nums`), `rejection_reason` (hanya saat `Rejected`, `break-words`), dan tautan `website_url` ter-sanitasi (`target="_blank" rel="noopener noreferrer"`). *(DILARANG menampilkan `verified_by` atau detail `verifier` di halaman pendaftar.)*
   - **`/admin/developers` (`AdminDeveloperQueuePanel` & `RejectDeveloperModal`):**
     - Filter & Kontrol: tab/filter `verification_status` (`pending` [default], `verified`, `rejected`, `all`), input `search`, ringkasan total & pagination (`current_page`, `last_page`, `total` dengan `tabular-nums`).
     - Kolom/Kartu Item Antrean: `studio_name`, `country`, tautan `website_url` (`<a href={safeUrl} target="_blank" rel="noopener noreferrer">` jika lolos `sanitizeExternalHttpUrl`, selain itu teks aman non-klik + `break-words`), `contact_email`, `contact_phone`, `supporting_document_note` (`break-words`), data pemohon (`profile.user?.full_name`, `@profile.user?.username`, `profile.user?.email`, `profile.user?.account_status` dengan fallback aman), `verification_status` badge, `created_at` / `verified_at` (`tabular-nums`), `profile.verifier?.full_name` & `rejection_reason` (`break-words`, bila ada), serta catatan *"Butuh verifikasi Admin lain"* saat `profile.user_id === currentAdminId`.
     - Modal Penolakan: nama studio target (`aria-labelledby`), textarea `rejection_reason` (validasi `.trim().length >= 10`..`1000`, counter karakter `tabular-nums`).
2. **Daftar Tombol Aksi & Endpoint BFF Tujuan:**
   - **Ajukan Profil Studio (`/developer/register` mode Register)** ➔ `POST /api/developer/profile` ➔ `setProfile(data)` (`Pending`) + `router.refresh()`
   - **Ajukan Ulang Verifikasi (`/developer/register` mode Rejected)** ➔ `PATCH /api/developer/profile` ➔ `setProfile(data)` (`Pending`) + `router.refresh()`
   - **Simpan Kontak Studio (`/developer/register` mode Verified)** ➔ `PATCH /api/developer/profile` *(hanya 4 field kontak)* ➔ `setProfile(data)` + `router.refresh()`
   - **Filter / Cari / Pindah Halaman Antrean (`/admin/developers`)** ➔ `GET /api/admin/developers?...`
   - **Setujui Studio (`/admin/developers` baris != milik sendiri)** ➔ `PATCH /api/admin/developers/[id]/verification` (`{ verification_status: "verified" }`) ➔ update lokal + refetch antrean terkontrol + `router.refresh()`
   - **Tolak Studio ➔ Buka Modal ➔ Konfirmasi Penolakan (`RejectDeveloperModal`)** ➔ `PATCH /api/admin/developers/[id]/verification` (`{ verification_status: "rejected", rejection_reason }`) ➔ update lokal + unmount modal + refetch antrean terkontrol + `router.refresh()`
   - **Batal / Tutup Modal (`RejectDeveloperModal`)** ➔ unmount modal bersih + kembalikan fokus ke tombol pemicu
3. **Spesifikasi 5 State Wajib (`DESIGN.md`):**
   - **Default:** Palet *Light-Only* (`#F8FAFC` kanvas, `#FFFFFF` kartu/tabel dengan border `1px solid #E2E8F0`, `#F1F5F9` header tabel/subtle), lencana semantik `--state-warning` (`Pending`), `--state-success` (`Verified`), `--state-danger` (`Rejected`), tombol `min-h-11 sm:min-h-10`, `break-words` untuk teks panjang, dan angka/tanggal `tabular-nums`. Aman tanpa horizontal scroll di `1280x680` (tabel desktop) dan `375x667` (kartu bertumpuk mobile).
   - **Loading:** `<Suspense>` skeleton di `/developer/register` dan `/admin/developers`; skeleton saat refetch filter/search; spinner & `disabled` pada tombol submit form, kedua tombol aksi baris `mutatingId` + kontrol tab/pagination antrean saat mutasi, serta tombol konfirmasi modal.
   - **Empty:** Mode belum mendaftar (`404`) menampilkan pengantar + form pendaftaran kosong terarah; antrean Admin kosong menampilkan pesan spesifik sesuai filter/search aktif + tombol *"Reset Filter"*.
   - **Error:** `FormAlert` untuk `409 DEVELOPER_PROFILE_ARCHIVED`, `409 DEVELOPER_PROFILE_LOCKED`, `409 DEVELOPER_PROFILE_ALREADY_EXISTS` (+ muat ulang status profil), `409 INVALID_VERIFICATION_TRANSITION`, `409 TARGET_USER_SUSPENDED`, `409 TARGET_USER_NOT_FOUND`, `403 FORBIDDEN_ROLE` / `SELF_VERIFICATION_FORBIDDEN`, `422` error per-field (`aria-describedby`), `429 Retry-After`, serta banner retry saat `5xx`/jaringan gagal. Error penolakan ditampilkan langsung di dalam `RejectDeveloperModal`.
   - **Focus / Disabled:** Ring fokus `focus-visible:outline-2 focus-visible:outline-offset-2` pada seluruh kontrol; input `studio_name` & `country` tetap bisa difokus (`readOnly`) saat `Verified`; seluruh input terkunci saat `Pending`; tombol aksi baris `user_id === currentAdminId` berstatus `disabled`.
4. **Visual Scope Lock:**
   - DILARANG menambahkan halaman/menu Epik selanjutnya (`/developer` dashboard game, `/developer/games`, `/developer/submissions/*`, `/admin/users`, `/admin/reports`, `/admin/audit-logs`), upload file biner PDF/NIB ke private storage (`E1-S4`), maupun *dark mode* toggle.

---

## 2. Kontrak Integrasi BFF Next.js (`frontend/src/app/api/`)

| Method & Route BFF Next.js | Upstream Endpoint Laravel (`docs/api/openapi.json`) | Perilaku Cookie (`session_only`), Cache (`no-store`), & Validasi |
| :--- | :--- | :--- |
| `GET /api/developer/profile` | `GET /api/v1/developer/profile` *(Bearer)* | Ambil cookie `igrs_auth_token` (jika kosong ➔ `401`); relay `200`, `404 DEVELOPER_PROFILE_NOT_FOUND`, `409 DEVELOPER_PROFILE_ARCHIVED`; `clearCookieOnAuthError: "session_only"`. |
| `POST /api/developer/profile` | `POST /api/v1/developer/profile` *(Bearer)* | `validateMutationPayload(developerProfileSubmissionSchema)` (`Origin/Host` + JSON + Zod `"" -> null`); forward ke Laravel; `clearCookieOnAuthError: "session_only"`; kembalikan `201` / `409` / `422` / `429`. |
| `PATCH /api/developer/profile` | `PATCH /api/v1/developer/profile` *(Bearer)* | `validateMutationPayload(developerProfileUpdateBffSchema)` (skema non-union semua field optional + `"" -> null` + min 1 field); forward field tervalidasi; `clearCookieOnAuthError: "session_only"`; kembalikan `200` / `404` / `409` / `422` / `429`. |
| `GET /api/admin/developers` | `GET /api/v1/admin/developers?...` *(Bearer Admin)* | Validasi query `adminDeveloperQueueQuerySchema` (`z.preprocess` `null/"" -> undefined`, `verification_status`, `search`, `per_page`, `page`); forward via `URLSearchParams`; `clearCookieOnAuthError: "session_only"` (pertahankan cookie pada `403 FORBIDDEN_ROLE`). |
| `PATCH /api/admin/developers/[id]/verification` | `PATCH /api/v1/admin/developers/{id}/verification` *(Bearer Admin)* | `await context.params`; validasi param `id` cocok `/^\d+$/` (tolak `400`); `validateMutationPayload(verifyDeveloperSchema)`; `clearCookieOnAuthError: "session_only"` (pertahankan cookie pada `403 SELF_VERIFICATION_FORBIDDEN` / `FORBIDDEN_ROLE`); kembalikan `200` / `403` / `404` / `409` / `422`. |

---

## 3. Peta Berkas Terdampak (*Blast Radius*)

### A. Berkas Eksisting yang Dimodifikasi
- `frontend/src/types/openapi.d.ts` — Regenerasi via `npm run generate:types` agar memuat schema `DeveloperProfileResource`, `StoreDeveloperProfileRequest`, `UpdateDeveloperProfileRequest`, `VerifyDeveloperProfileRequest`, dan path `/v1/developer/profile` + `/v1/admin/developers*`.
- `frontend/src/lib/bff-security.ts` — Perluasan `clearCookieOnAuthError` mendukung mode `"session_only"` (hanya hapus cookie pada `401` atau `403` `ACCOUNT_SUSPENDED` / `EMAIL_NOT_VERIFIED` / `ACCOUNT_UNAVAILABLE`).
- `frontend/src/components/layout/SiteHeaderSession.tsx` — Hitung `isAdmin` dari `user.roles`, naikkan breakpoint desktop menjadi `hidden lg:flex`, tambah link `/developer/register` & kondisional `/admin/developers`, dan teruskan `isAdmin` ke `MobileMenuToggle`.
- `frontend/src/components/layout/MobileMenuToggle.tsx` — Tambah prop opsional `isAdmin?: boolean`, naikkan breakpoint container ke `lg:hidden` (selaras `SiteHeaderSession`), dan render tautan `/developer/register` + kondisional `/admin/developers` (`min-h-11`).
- `frontend/src/app/(protected)/dashboard/page.tsx` — Sambungkan kartu `"Profil Studio Developer"` ke `/developer/register` (termasuk status lencana semantik & deskripsi kondisi) serta tampilkan akses cepat `/admin/developers` bagi `isAdmin`.
- `frontend/e2e/mock-laravel-server.mjs` — Tambah akun seed `admin@example.com` + skenario studio milik admin sendiri + endpoint stateful `/api/v1/developer/profile` & `/api/v1/admin/developers*`.

### B. Berkas Baru yang Dibuat
- **Utilities, Validators, & Server Prefetch (`frontend/src/lib/`):**
  - `external-url.ts` (`sanitizeExternalHttpUrl`)
  - `validators/developer.ts` (Zod schemas `developerProfileSubmissionSchema`, `developerVerifiedContactsSchema`, `developerProfileUpdateBffSchema`, `verifyDeveloperSchema`, `adminDeveloperQueueQuerySchema` + TypeScript types berbasis `openapi.d.ts` + `page?: number`)
  - `developer-server.ts` (Server Component prefetch helper pembaca `cookies()` + guard `forbidden` untuk `403 FORBIDDEN_ROLE`)
- **BFF Route Handlers (`frontend/src/app/api/`):**
  - `developer/profile/route.ts` (`GET`, `POST`, `PATCH`)
  - `admin/developers/route.ts` (`GET`)
  - `admin/developers/[id]/verification/route.ts` (`PATCH` dengan `await context.params`)
- **Komponen UI (`frontend/src/components/`):**
  - `developer/VerificationStatusBadge.tsx`
  - `developer/DeveloperRegistrationPanel.tsx`
  - `admin/RejectDeveloperModal.tsx`
  - `admin/AdminDeveloperQueuePanel.tsx`
- **Halaman App Router (`frontend/src/app/(protected)/`):**
  - `developer/register/page.tsx`
  - `admin/developers/page.tsx`
- **Automated Tests (`frontend/tests/` & `frontend/e2e/`):**
  - `tests/unit/developer-helpers.test.ts` (`sanitizeExternalHttpUrl`, validator schemas non-union, `z.preprocess` `"" -> null` & `null/"" -> undefined`)
  - `tests/unit/developer-bff-routes.test.ts` (semua 5 BFF routes developer/admin, validasi `[id]` `400`, query forwarding `page`, `"session_only"` `403` vs `401`/`ACCOUNT_SUSPENDED`, `429 Retry-After`)
  - `tests/unit/developer-registration-panel.test.tsx` (4 mode form, `409 ARCHIVED`/`ALREADY_EXISTS`, `readOnly` & payload minimal + `setProfile` saat `Verified`, `rel="noopener noreferrer"`, `router.refresh()`)
  - `tests/unit/admin-developer-queue.test.tsx` (filter/search/pagination + lock selama mutasi + `statusFilter !== "all"`, `RejectDeveloperModal` conditional unmount & `.trim().length >= 10` & restore focus, *preventive self-disable*, fallback nullable `user`/`verifier`, sanitasi link XSS `javascript:`)
  - `e2e/developer-verification.spec.ts` (Playwright alur penuh + guard `403` non-Admin + self-disable Admin + viewport `1280x680` & `375x667`)

---

## 4. Rencana Eksekusi *Bottom-Up*

1. **Langkah 1 — Sinkronisasi Kontrak OpenAPI:**
   - Jalankan `npm run generate:types` di `frontend/` agar `src/types/openapi.d.ts` menyertakan tipe Issue #7 (`DeveloperProfileResource`, request bodies, dan path responses).
2. **Langkah 2 — Utilitas Keamanan URL, Validator Zod, BFF Cookie Policy, & Server Prefetch:**
   - Implementasikan `external-url.ts` (`sanitizeExternalHttpUrl`), `validators/developer.ts` (termasuk `developerProfileUpdateBffSchema` non-union, `adminDeveloperQueueQuerySchema` `z.preprocess`, dan tipe query dengan `page?: number`), perluasan `clearCookieOnAuthError: "session_only"` di `bff-security.ts`, dan helper `developer-server.ts` (baca `AUTH_COOKIE_NAME` dari `await cookies()` + petakan `403 FORBIDDEN_ROLE` ➔ `forbidden`).
3. **Langkah 3 — BFF Route Handlers (`src/app/api/`):**
   - Implementasikan `api/developer/profile/route.ts` (`GET`, `POST`, `PATCH`), `api/admin/developers/route.ts` (`GET`), dan `api/admin/developers/[id]/verification/route.ts` (`PATCH` dengan `await context.params` + validasi `/^\d+$/`), seluruhnya memakai `clearCookieOnAuthError: "session_only"`.
4. **Langkah 4 — Komponen UI & Modal (`DESIGN.md` Light-Only):**
   - Bangun `VerificationStatusBadge`, `DeveloperRegistrationPanel`, `RejectDeveloperModal` (*conditional unmount*, `.trim().length >= 10`, restore focus, A11y dialog), dan `AdminDeveloperQueuePanel` (isolasi `initialQueue`, `AbortController`, lock mutasi per baris & filter, `target="_blank" rel="noopener noreferrer"`, `break-words`, optional chaining nullable, *preventive self-disable*).
5. **Langkah 5 — Halaman App Router & Integrasi Navigasi:**
   - Buat `(protected)/developer/register/page.tsx` dan `(protected)/admin/developers/page.tsx` dengan `<Suspense>`, lalu perbarui `SiteHeaderSession.tsx` (`hidden lg:flex`), `MobileMenuToggle.tsx` (`lg:hidden` + `isAdmin`), dan `(protected)/dashboard/page.tsx`.
6. **Langkah 6 — Piramida Pengujian (`/tdd` ➔ `/execute`) & 4-Tier Quality Gate:**
   - Pada `/tdd`, tulis unit test, component test Vitest, perluas `mock-laravel-server.mjs`, dan susun `e2e/developer-verification.spec.ts` (*Red*).
   - Pada `/execute`, implementasikan kode hingga hijau (*Green*), lalu verifikasi `npx tsc --noEmit`, `npm run lint` (0 errors, 0 warnings), `npm test`, `npm run build`, dan `npm run test:e2e` pada `1280x680` & `375x667`.

---

## 5. Sisi Gelap & Biaya Laten (*Trade-Offs*)
- **Perawatan `mock-laravel-server.mjs`:** Menambahkan alur stateful developer/admin membuat berkas mock E2E lebih kompleks; jika aturan validasi di Laravel berubah di epik berikutnya, mock E2E wajib ikut diperbarui agar tidak terjadi *mock drift*.
- **Koordinasi `router.refresh()` & `GET` Refetch Antrean:** Setelah Admin melakukan *Approve*/*Reject*, UI melakukan pembaruan state lokal segera + refetch `GET /api/admin/developers` + `router.refresh()` (+1 roundtrip singkat), namun menjamin konsistensi urutan FIFO, paginasi, dan hitungan total dibanding mengandalkan mutasi lokal semata.
- **Sensitivitas `bff-security.ts` & Breakpoint Header `lg:`:** Mode `"session_only"` menyentuh helper bersama auth/profile (regresi dicegah lewat kompatibilitas `boolean` & unit test `bff-routes.test.ts`), dan breakpoint `lg:` memindahkan viewport tablet `640px–1023px` ke drawer mobile demi mencegah teks navigasi berjejalan.
