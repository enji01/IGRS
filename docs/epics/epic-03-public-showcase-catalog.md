---
epic_name: "Etalase Publik, Katalog Game IGRS, Panduan Klasifikasi & FAQ (E3-S1)"
created_at: "2026-12-16"
status: "COMPLETED"
milestone: "Epik 3: Etalase Publik, Ekosistem Komunitas, Hardening & Rilis"
---

# EPIK: Etalase Publik, Katalog Game & Panduan IGRS (`E3-S1`)

## 1. Latar Belakang & Nilai Bisnis
Etalase publik menjadi gerbang utama masyarakat, orang tua, dan pemain untuk menelusuri game yang telah lulus evaluasi klasifikasi usia resmi IGRS dan berstatus `released` (`FR-14`, `RULE-02`, `RULE-03`). Seluruh konten game `unreleased`, belum memiliki kategori resmi, terarsip, atau milik studio tidak terverifikasi wajib terisolasi penuh dari rute publik maupun stream aset media.

## 2. Konsensus Arsitektur & Invariant Inti
- **`RULE-03` Visibility Boundary (Strict Zero-Leak):** Katalog publik hanya mengembalikan game dengan `release_status = released`, `official_age_category_id != null`, `deleted_at IS NULL`, studio terverifikasi aktif (`verification_status = verified`, `!trashed()`), dan memiliki versi terbit (`is_published_version = true`). Endpoint stream gambar publik `/api/v1/public/assets/{gameAsset}` hanya melayani aset bertipe `cover` / `screenshot` milik submission `approved` dari versi terbit tersebut dan membalas `404` untuk kondisi lain (anti-oracle).
- **`RULE-02` Lock & Simulasi:** `/api/v1/public/rating-guide` menyajikan 6 tingkat klasifikasi usia IGRS (`SU`, `3+`, `7+`, `13+`, `15+`, `18+`) urut `sort_order`, indikator muatan konten aktif, serta catatan penafian simulasi akademik.
- **Anti-SQLi & Anti-N+1 (`Model::preventLazyLoading`):** Pencarian teks (`q` / `search`) mensanitasi wildcard `LIKE`; seluruh relasi (`officialAgeCategory`, `developerProfile`, `genres`, `platforms`, `published_version` + `cover_asset_id`) di-eager-load tanpa query N+1.

## 3. Master Checklist Pelaksanaan
- [x] **Fase 1 (`E3-S1a`):** Backend Public Game Catalog API (`GET /api/v1/public/games`, `GET /api/v1/public/rating-guide`, `GET /api/v1/public/assets/{gameAsset}`) + Rate Limit `api-public` + OpenAPI Contract (Target Modul: `backend/`, `docs/api/openapi.json`) — Status: Selesai (Issue #33)
- [x] **Fase 2 (`E3-S1b`):** Frontend Next.js Landing Page (`/`), Katalog Game Publik + Live Search & Multi-Filter (`/games`), Panduan Klasifikasi IGRS (`/rating-guide`), & FAQ (`/about`) + Playwright Verification (Target Modul: `frontend/`) — Status: Selesai (Issue #35)

## 4. Log Perjalanan, Utang Teknis, & Keputusan Penting
- **2026-12-16 (`/feature-spec E3-S1a` — Issue #33 Diterbitkan):** Memulai Epik 3 dengan memecah `E3-S1` secara *Contract-First* menjadi `E3-S1a` (Backend Public Catalog, Rating Guide & Public Cover Asset Stream API + `api-public` 120/min rate limiter) dan `E3-S1b` (Frontend Next.js Etalase Publik).
- **2026-12-20 (`/review E3-S1a` — Issue #33 PASS):** Terimplementasi penuh pada branch `feature/issue-33-backend-public-catalog-api` (`99/99` PHPUnit tests / `1.095` assertions, `Pint` pass, Scramble export 0 warnings, `0` breaking changes OpenAPI, API Linter `85.9/100.0`, Adversarial Code Review `PASS`). Siap lanjut ke **Fase 2 (`E3-S1b`)**.
- **2026-12-20 (`/review E3-S1b` — Issue #35 PASS):** Terimplementasi penuh pada branch `feature/issue-35-frontend-public-showcase-ui` (`tsc --noEmit` 0 errors, ESLint 0 warnings, Vitest `26/26` files / `95/95` tests, `next build` exit 0, `finish_lint.py` 0 blocker/high, Playwright E2E `6/6` `desktop-1280x680` & `mobile-375x667`, serta Adversarial Code Review `PASS`). Epik `E3-S1` resmi `COMPLETED`.
