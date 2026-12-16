# Tech Spec & UI Contract — Issue #31 (`E2-S5b`)

- **Tiket:** [#31](https://github.com/enji01/IGRS/issues/31) (`E2-S5b` — Frontend Next.js Admin Governance Panel `/admin`, `/admin/users`, `/admin/settings`, `/admin/audit-logs` & BFF Layer)
- **Epik:** `docs/epics/epic-02-admin-governance.md` (Fase 2 dari `E2-S5`)
- **Branch:** `feature/issue-31-frontend-admin-governance-ui`
- **Referensi Aturan:** `PRD.md` (`FR-03`, `FR-13`, `FR-18`, `RULE-02`, `RULE-05`, `RULE-11`, `RULE-12`), `.agents/rules/ARCHITECTURE.md`, `.agents/rules/DESIGN.md`

---

## 1. Keputusan Arsitektur Kunci (`[ADR]` & Saran Mentor)

1. **`[ADR-031-01]` Server-Side Admin RBAC Gate Terpusat (`admin-server.ts`):**
   - Seluruh halaman `/admin`, `/admin/users`, `/admin/settings`, `/admin/audit-logs` memakai helper Server Component bersama `resolveAdminPageSession()` (`getCurrentUserSession()` + cek `admin` role + cookie `AUTH_COOKIE_NAME`) sebelum memanggil Laravel API, mencegah flash UI atau pembocoran skema ke aktor non-Admin (`401 -> /login`, `invalid -> /api/auth/session-clear`, non-admin -> `403 Panel`).
   - Seluruh BFF route mutasi mengirim/menerima `noStoreJson` + `relayUpstreamJson(..., { clearCookieOnAuthError: "session_only" })` + `validateSameOriginMutation`. Mutasi dengan JSON payload (`PATCH /users/[id]/roles`, `PATCH /users/[id]/status`, `PATCH /settings/categories/[id]`, `POST /settings/indicators`, `PATCH /settings/indicators/[id]`) memakai `validateMutationPayload(request, schema)`; mutasi tanpa JSON body (`DELETE /api/admin/users/[id]`, `POST /api/admin/users/[id]/restore`) memakai `validateSameOriginMutation(request)` (tanpa `parseJsonBody`).
   - Parameter dinamis `[id]` pada BFF & Server Fetcher wajib lolos regex `^\d+$` (`400 INVALID_PARAMETER`).

2. **`[ADR-031-02]` Penguncian Visual `RULE-02` & Guard Mutasi Kritis di Client:**
   - Di `/admin/settings`: 6 kategori usia IGRS (`SU`, `3+`, `7+`, `13+`, `15+`, `18+`) merender `code`, `min_age`, `sort_order` secara `read-only` (terkunci) dan hanya memperbolehkan edit `name` (`min 3`) & `description` (`min 10`). Form tambah indikator (`StoreIndicatorRequest`) menormalisasi `code` (`trim().toLowerCase()`) dan memvalidasi `sort_order` di `1..65535`. Toggle `is_active` pada indikator terakhir menampilkan feedback error server `409` secara inline tanpa menutup daftar.
   - Di `/admin/users`: tombol ubah role, suspend, dan arsip (`Soft Delete`) dinonaktifkan untuk `user.id === currentAdminId` (preventive self-disable) serta menangani `422` `last active verified admin` dengan jelas. Modal arsip pengguna memakai `useModalDialogA11y` (focus trap / Escape). Filter mendukung `search`, `role`, `account_status`, `include_trashed` (`true`/`false`), dan `page`.

3. **`[ADR-031-03]` Header Navigasi Admin Terkonsolidasi (`SiteHeaderSession` & `AdminNavTabs`):**
   - Di `SiteHeaderSession.tsx` dan `MobileMenuToggle.tsx`, tautan Admin mengarah ke `/admin` (*Panel Admin*) alih-alih hanya `/admin/developers`, menjaga lebar header tetap lapang pada `1280px`.
   - Keempat halaman `/admin`, `/admin/developers`, `/admin/users`, `/admin/settings`, dan `/admin/audit-logs` memakai komponen navigasi tab bersama `<AdminNavTabs active="dashboard" | "developers" | "users" | "settings" | "audit-logs" />` agar perpindahan antar menu admin mulus di desktop & mobile (`flex-wrap` / horizontal touch target `>= 40px`).
   - `/admin/developers/page.tsx` juga menyertakan `<AdminNavTabs active="developers" />`.

4. **`[ADR-031-04]` Tipe TypeScript & Audit Log Explorer Aman (`RULE-12`):**
   - `frontend/src/lib/validators/admin-governance.ts` mendefinisikan interface & Zod schema selaras payload Laravel (`AdminDashboardData`, `AdminAuditLogItem`, `ClassificationSettingCategory`, `ClassificationSettingIndicator`, `AdminUsersListResponse`) tanpa terjebak tipe `& Record<string, never>` dari `openapi.d.ts`.
   - `AdminAuditLogsPanel` merender badge `actor_type` (`Manusia` vs `Sistem`), IP address & timestamp monospace `tabular-nums`, tombol expandable `Lihat Snapshot` (`old_values`/`new_values` via `<pre>`), serta banner penegasan `RULE-12` append-only tanpa tombol ubah/hapus.

---

## 2. Kontrak UI Overnight (`/prototype` Contract — `DESIGN.md` Light-Only)
- **Mode Tema:** Light-Only (`--bg-canvas: #F8FAFC`, `--bg-surface: #FFFFFF`, `--border-default: #E2E8F0`, `--brand-primary: #1E3A8A`), teks minimum `14px` fungsional (`12px` / `text-xs` minimum untuk badge/mono — nol `text-[11px]`), `tabular-nums` pada seluruh KPI & timestamp.
- **5 Status Wajib per Layar:**
  - *Default/Ready:* Data terstruktur dalam kartu flat `rounded-xl border border-border-default shadow-xs`.
  - *Loading:* Skeleton baris/kartu saat refetch client filter/pagination/mutasi.
  - *Empty:* Pesan kosong informatif + tombol reset filter ketika filter aktif.
  - *Error:* `FormAlert variant="danger"` + tombol retry (`Coba Lagi`) + link `/login` bila `401`.
  - *Focus/Disabled:* `focus-visible:outline-2`, `min-h-11 sm:min-h-10`, disable saat request berjalan atau `isSelf`.
- **Zero Technical Copy Leak:** Pesan user-facing berbahasa Indonesia institusional bebas stack trace, dan nol kontrol `[PROTOTYPE-ONLY]`.

---

## 3. Rencana TDD (`MANDATORY_TEST_SCOPE`)
1. **`frontend/tests/unit/admin-governance-bff-routes.test.ts`:**
   - Auth `401` tanpa cookie, `403 INVALID_ORIGIN` pada mutasi lintas origin, `400 INVALID_PARAMETER` non-digit `[id]`, `422` pada query filter tidak valid (`audit-logs` / `users`), validasi payload `PATCH /settings/categories/[id]` menolak field terkunci (`code`/`min_age`/`sort_order`/`is_active`), bodyless `DELETE /users/[id]` & `POST /users/[id]/restore`, `no-store` & `clearCookieOnAuthError: "session_only"`.
2. **`frontend/tests/unit/admin-governance-panels.test.tsx`:**
   - `AdminDashboardPanel`: KPI counts `tabular-nums`, tautan cepat, recent audit logs, error state.
   - `AdminUsersPanel`: filter `include_trashed`, self-disable pada `currentAdminId`, toggle modal konfirmasi arsip -> `DELETE /api/admin/users/[id]`, tombol pulihkan -> `POST /api/admin/users/[id]/restore`, dan editor multi-role.
   - `AdminSettingsPanel`: `code`/`min_age` kategori terkunci `readOnly`, edit deskripsi kategori, tambah indikator baru, error inline `409` pada toggle nonaktif indikator terakhir.
   - `AdminAuditLogsPanel`: filter `search` / `actor_type` / `date_from` / `date_to`, expandable snapshot, empty & error reset CTA.
3. **Playwright E2E (`frontend/e2e/admin-governance.spec.ts`):**
   - Verifikasi nyata pada `1280x680` & `375x667` across `/admin`, `/admin/users`, `/admin/settings`, `/admin/audit-logs` dengan zero horizontal overflow, zero console errors, & screenshot inspection.
