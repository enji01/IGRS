# Tech Spec — Issue #29 (`E2-S5a`)

- **Tiket:** [#29](https://github.com/enji01/IGRS/issues/29) (`E2-S5a` — Backend Admin Governance Dashboard, IGRS System Settings, Immutable Audit Logs Explorer & User Soft-Delete API)
- **Epik:** `docs/epics/epic-02-admin-governance.md` (Fase 1 dari `E2-S5`)
- **Branch:** `feature/issue-29-backend-admin-governance-api`
- **Referensi Aturan:** `PRD.md` (`FR-03`, `FR-13`, `FR-18`, `RULE-02`, `RULE-05`, `RULE-11`, `RULE-12`), `.agents/rules/ARCHITECTURE.md`

---

## 1. Keputusan Arsitektur Kunci (`[ADR]` & Saran Mentor)

1. **`[ADR-029-01]` Penguncian `RULE-02` & Anti-Write-Skew Lock Indikator:**
   - 6 kategori usia IGRS (`SU`, `3+`, `7+`, `13+`, `15+`, `18+`) tidak boleh ditambah, dihapus, diubah `code`, `min_age`, `sort_order`, maupun dinonaktifkan (`is_active`).
   - `UpdateCategorySettingRequest` menormalisasi `trim()` pada `prepareForValidation()`, memvalidasi `name` (`min:3|max:100`) & `description` (`min:10|max:1000`), serta menandai `code`, `min_age`, `sort_order`, `is_active` sebagai `prohibited` (`422`).
   - `StoreIndicatorRequest` & `UpdateIndicatorRequest` menormalisasi `trim()` + lowercase `code` (`regex:/^[a-z0-9]+(?:_[a-z0-9]+)*$/`), membatasi `sort_order` di `1..65535` (mengikuti `unsignedSmallInteger`), memvalidasi `default_min_age_category_id` aktif, dan melarang mutasi `code` pada `PATCH`.
   - Di dalam `DB::transaction()` saat mutasi indikator, backend mengunci **seluruh** master `ClassificationIndicator::query()->orderBy('id')->lockForUpdate()->get()` guna mencegah write-skew menonaktifkan 2 indikator aktif terakhir sekaligus (`409 CANNOT_DEACTIVATE_LAST_INDICATOR`), serta hanya menulis `audit_logs` bila ada perubahan aktual (`isDirty()`).

2. **`[ADR-029-02]` Soft Delete & Restore Akun Pengguna (Deterministic Lock + OpenAPI Non-Breaking):**
   - `AdminUserRoleService::archiveUser()` mengunci user via `lockUsersForAdminMutation()`, menambahkan cek eksplisit `! $lockedActor->trashed()` dan `! $candidate->trashed()`, memblokir `self-archive` dan arsip `last active verified admin` (`422`), mencabut seluruh token Sanctum target, memanggil `$lockedTarget->delete()` (`deleted_at`) tanpa mengubah `account_status`, dan mencatat `admin.user_archived`.
   - `AdminUserRoleService::restoreUser(User $actor, int $userId)` mengunci ascending ID melalui **satu** query `User::withTrashed()->whereIn('id', array_unique([$actor->id, $userId]))->orderBy('id')->lockForUpdate()->get()` (termasuk admin aktif bila diperlukan konsistensi actor guard), mengembalikan `404 USER_NOT_FOUND` jika absen, `409 USER_NOT_ARCHIVED` jika belum terarsip, memulihkan `restore()`, dan mencatat `admin.user_restored`.
   - `EnsureUserIsActiveAndVerified` mengecek `$user->trashed()` (`403 ACCOUNT_UNAVAILABLE`), `AdminUserController::index()` menormalisasi query boolean `include_trashed` (`"true"`/`"false"`/`1`/`0`), dan `UserResource` menyertakan `'deleted_at' => $this->when($request->routeIs('api.v1.admin.*'), fn (): ?string => $this->deleted_at?->toIso8601String())` agar kontrak `/auth/*` & `/profile` bebas breaking change.

3. **`[ADR-029-03]` Immutable Audit Logs Explorer (`GET /api/v1/admin/audit-logs`) Anti-N+1 & Sanitized:**
   - Filter tervalidasi `search` (wildcard-escaped pada `action`, `actor_email`, `auditable_type`), `actor_type` (`human|system`), `action`, `date_from`, `date_to` (`after_or_equal:date_from`, dikonversi ke `CarbonImmutable::parse(...)->startOfDay()` / `->endOfDay()` agar index `created_at` aktif), `per_page` (`1..100`), terurut `orderByDesc('created_at')->orderByDesc('id')`.
   - Eager load `['actor' => fn ($q) => $q->withTrashed()->select(['id', 'full_name', 'username'])]` agar aktor terarsip tetap terbaca tanpa lazy loading.
   - `AdminAuditLogResource` menerapkan null-guard sebelum `AuditLog::sanitizeValues(...)` pada `old_values` & `new_values`.

4. **`[ADR-029-04]` Konsolidasi Governance Dashboard (`GET /api/v1/admin/dashboard`):**
   - Mengagregasi `user_counts`, `developer_counts`, `submission_counts`, `settings_counts`, `recent_audit_logs` (5 entri terbaru via `AdminAuditLogResource::collection`), dan `unread_notifications_count` dengan casting integer eksplisit untuk OpenAPI 0 warnings, serta memasang `'throttle:api-authenticated'` pada `/admin/users` dan `->whereNumber('userId')` + transformer Scramble `404`/`409`/`422`/`201` di `AppServiceProvider`.

---

## 2. Daftar Endpoint API Baru & Diperbarui (`/api/v1/admin/*`)
Seluruh grup `/api/v1/admin/*` memakai middleware `['auth:sanctum', 'active_verified', 'role:admin', 'throttle:api-authenticated']`:
- `GET /api/v1/admin/dashboard` (`api.v1.admin.dashboard`)
- `GET /api/v1/admin/audit-logs` (`api.v1.admin.audit-logs.index`)
- `GET /api/v1/admin/settings` (`api.v1.admin.settings.index`)
- `PATCH /api/v1/admin/settings/categories/{category}` (`api.v1.admin.settings.categories.update`)
- `POST /api/v1/admin/settings/indicators` (`api.v1.admin.settings.indicators.store`)
- `PATCH /api/v1/admin/settings/indicators/{indicator}` (`api.v1.admin.settings.indicators.update`)
- `DELETE /api/v1/admin/users/{user}` (`api.v1.admin.users.destroy`)
- `POST /api/v1/admin/users/{userId}/restore` (`api.v1.admin.users.restore`)

*(Catat route names untuk Scramble 404/409/422 & 201 transformers di `AppServiceProvider.php`.)*

---

## 3. Rencana TDD (`MANDATORY_TEST_SCOPE`)
`backend/tests/Feature/Api/V1/Admin/AdminGovernanceAndAuditTest.php`:
1. RBAC non-admin (`Player`, `Developer`, `Evaluator`, `Guest`) ditolak `401`/`403` pada seluruh endpoint `/admin/dashboard`, `/admin/settings*`, `/admin/audit-logs`, `/admin/users/{id}` archive & restore.
2. `/admin/dashboard` mengembalikan seluruh metrik counts akurat + 5 audit logs terbaru tanpa lazy loading.
3. `/admin/settings` mengunci 6 kategori usia `RULE-02` (tolak `code`/`min_age`/`sort_order`/`is_active` dengan 422, izinkan update `name` & `description` dengan jejak `audit_logs`), mengizinkan pembuatan & update/toggle indikator IGRS, serta menolak menonaktifkan indikator aktif terakhir (`409 CANNOT_DEACTIVATE_LAST_INDICATOR`).
4. `/admin/audit-logs` mendukung filter `search` (termasuk wildcard `%`), `actor_type`, `action`, `date_from`/`date_to` (`422` jika rentang terbalik), dan memverifikasi redaksi key sensitif pada output JSON.
5. Soft-delete user (`DELETE /admin/users/{user}`) menolak self-archive & last-active-verified-admin (`422`), mengarsip user biasa (`deleted_at` terisi + token dicabut), muncul di `GET /admin/users?include_trashed=true`, serta dapat dipulihkan lewat `POST /admin/users/{userId}/restore` (`409` jika belum terarsip) dengan audit trail lengkap (`admin.user_archived`, `admin.user_restored`).
