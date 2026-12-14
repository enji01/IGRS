---
epic_name: "Pengajuan Game, Aset Privat & 3-Step Submission Wizard (E1-S4)"
created_at: "2026-12-14"
status: "COMPLETED"
milestone: "Epik 1: Fondasi Aplikasi, Auth/RBAC & Pengajuan Dasar"
---

# EPIK: Pengajuan Game, Aset Privat & *3-Step Submission Wizard* (`E1-S4`)

## 1. Latar Belakang & Nilai Bisnis
Sebelum masuk ke *Async AI Pre-Rating* (`E2-S1`) dan *Split-Screen Evaluator Workbench* (`E2-S2`), `Developer` memerlukan alur kerja penuh untuk menyusun *Draft* pengajuan game (`v1.0 InitialRelease`), mengunggah aset media privat (cover, screenshot, video gameplay/cutscene, dokumen, audio), mengisi deklarasi konten berbasis indikator IGRS, menghapus *Draft* yang belum pernah disubmit secara bersih, hingga menekan *Submit* secara aman (`FR-05`, `FR-06`, `RULE-07`, `RULE-09`, `RULE-10`, `RULE-11`, `RULE-12`, `UJ-1`). Pemecahan *Split-Story Contract-First* menjaga kontrak REST API, validasi MIME biner, dan skema `docs/api/openapi.json` matang terlebih dahulu (`E1-S4a`) sebelum antarmuka *3-Step Submission Wizard* di Next.js (`E1-S4b`) dibangun di atasnya.

## 2. Konsensus Arsitektur & Invariant Inti
- **Prasyarat `Draft` vs `Submit` (`RULE-07`):** Akun dengan profil studio terdaftar (`Pending`, `Rejected`, atau `Verified`) boleh membuat, mengubah, dan menghapus permanen *Draft*, sedangkan aksi **`Submit`** mutlak terkunci hingga `DeveloperProfile.verification_status === 'verified'` + role `developer` aktif.
- **Syarat Minimum `Submit` MVP:** Metadata lengkap + `>= 1` Genre + `>= 1` Platform + `>= 1` Cover + `>= 1` Screenshot + `ContentDeclaration` terkonfirmasi (`confirmed_accurate = true`); aset video, audio, dan dokumen bersifat opsional.
- **Private Storage (`OQ-02` / `BDR-003`):** Disk `'private'` berbasis `local` (`storage/app/private`, configurable ke `s3` via `PRIVATE_FILESYSTEM_DRIVER`); tidak ada aset privat yang boleh terekspos ke `public/storage`. Streaming hanya dilayani lewat `GET /api/v1/assets/{asset}` dengan Policy (`owner` / `evaluator` / `admin`), `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`, serta dukungan HTTP `Range`.
- **Hard Delete Draft & Concurrency:** *Hard Delete* khusus `status === 'draft'` menggunakan urutan terbalik FK `restrictOnDelete()` di dalam `DB::transaction()` + penghapusan file fisik via `DB::afterCommit()`, validasi magic-bytes `finfo` (cover/screenshot khusus raster `jpeg`/`png`/`webp`, tolak SVG), serta `lockForUpdate()` + `audit_logs` pada transisi `Draft ➔ Submitted`.

## 3. Master Checklist Pelaksanaan
- [x] **Fase 1 (`E1-S4a`):** Backend REST API Taxonomies, Game/Version/Draft Submission CRUD & Hard Delete, Private Disk `'private'` Upload/Streaming, Content Declaration, Submit State Machine, Audit Logs & OpenAPI Contract (Target Modul: `backend/`, `docs/api/openapi.json`) — Status: Selesai (Issue #11)
- [x] **Fase 2 (`E1-S4b`):** Frontend Next.js `/developer/games`, *3-Step Submission Wizard* (`/developer/submissions/[id]/edit`), BFF/Multipart Upload Layer & Codegen (Target Modul: `frontend/`) — Status: Selesai (Issue #13)

## 4. Log Perjalanan, Utang Teknis, & Keputusan Penting
- **2026-12-14 (`/feature-spec E1-S4`):** Konsensus mengunci *Split-Story Contract-First* (`E1-S4a` Backend ➔ `E1-S4b` Frontend), penutupan `OQ-02` (`BDR-003` — disk `'private'` lokal `storage/app/private`), prasyarat *Draft* (studio terdaftar) vs *Submit* (`Verified` + min Cover & Screenshot & Deklarasi), serta proteksi `restrictOnDelete()` lewat ordered `forceDelete()` + `DB::afterCommit()`.
- **2026-12-14 (`/feature-spec E1-S4a` — Issue #11 Diterbitkan):** Tiket Level 3 Backend (`E1-S4a`) resmi diterbitkan sebagai Issue #11 dan ditautkan ke `ROADMAP.md` (`- [ ]`). Mengunci `'private'` disk (`BDR-003`), ordered reverse-FK `forceDelete()` + `DB::afterCommit()`, magic-byte MIME check `finfo` (no-SVG, `nosniff`), streaming HTTP `Range`, dan `lockForUpdate()` saat `Submit`.
- **2026-12-14 (`/review` `E1-S4a` — Issue #11 Lulus QA):** Seluruh API `Draft`/`Upload`/`Streaming` (Opsi `10A` privasi Draft Evaluator), otorisasi middleware `->can(...)` (Opsi `3B`), MIME `application/ogg` (Opsi `4A`), *full-sync* deklarasi, *Hard Delete* reverse-FK, State Machine `RULE-09`, dan `docs/api/openapi.json` (`0` breaking change) lulus **64/64 tes PHPUnit** (`656` asersi) & Pint; siap untuk Fase 2 (`E1-S4b` Frontend Wizard).
- **2026-12-14 (`/review` `E1-S4b` — Issue #13 Lulus QA):** Antarmuka `/developer/games`, `/developer/games/new`, dan *3-Step Submission Wizard* (`/developer/submissions/[id]/edit`) + 8 BFF Route Handlers (termasuk streaming privat `/api/assets/[id]` tanpa membocorkan `file_path`) + gate `RULE-07` + modal konfirmasi a11y + sinkronisasi `openapi.d.ts` lulus `finish_lint.py` (`CLEAN`), 54/54 Vitest, ESLint, `tsc --noEmit`, `next build`, dan 6/6 Playwright E2E (`1280x680` & `375x667`). Epik `E1-S4` resmi **COMPLETED**!
