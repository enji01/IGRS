---
epic_name: "Halaman Detail Game Publik, Community Rating 5-Aspek & COI Guard (E3-S2)"
created_at: "2026-12-20"
status: "IN_PROGRESS"
milestone: "Epik 3: Etalase Publik, Ekosistem Komunitas, Hardening & Rilis"
---

# EPIK: Detail Game Publik & Community Rating 5-Aspek (`E3-S2`)

## 1. Latar Belakang & Nilai Bisnis
Setelah pengguna menemukan game melalui katalog publik (`/games`), mereka memerlukan halaman detail game terpadu (`/games/[slug]`) yang menyajikan keputusan klasifikasi usia resmi IGRS beserta indikator kontennya (`RULE-01`) sekaligus memungkinkan `Player` memberikan penilaian kualitas pengalaman bermain dalam 5 aspek dan ulasan tertulis (`FR-15`, `FR-16`) tanpa konflik kepentingan (`RULE-06`).

## 2. Konsensus Arsitektur & Invariant Inti
- **`RULE-01` Strict Separation:** Data detail game publik memisahkan blok *Official Age Classification* (bersumber dari `officialAgeCategory` & `EvaluationDetail` pada versi terbit `approved`) dari blok *Community Rating* 5-aspek (`gameplay`, `visuals`, `audio`, `story`, `value`). Payload publik dilarang keras mengekspos `ai_result`.
- **`RULE-03` Visibility Boundary & Anti-Oracle:** Game `unreleased`, belum terklasifikasi, soft-deleted, atau milik studio non-verified membalas `404 PUBLIC_GAME_NOT_FOUND` seragam baik di endpoint detail/ulasan publik maupun di endpoint rating terautentikasi.
- **`RULE-06` Conflict-of-Interest Guard & 1-Per-Game Uniqueness:** Unique index `(game_id, user_id)` pada `community_ratings`; `DB::transaction()` memblokir developer pemilik studio game dan evaluator yang pernah mengklaim atau memutuskan salah satu submission game tersebut (`403 COI_*`). Setiap `Player` memiliki maksimal 1 entri aktif per game (upsert via `PUT`, mendukung *restore* jika sebelumnya di-soft-delete), dengan `overall_rating` dihitung di server dan dicatat di `audit_logs` (`RULE-11`, `RULE-12`).

## 3. Master Checklist Pelaksanaan
- [x] **Fase 1 (`E3-S2a`):** Backend DB Migration `community_ratings`, `CommunityRatingService` (`RULE-06` COI guard & 5-aspect aggregation), Public Game Detail & Reviews API + Authenticated Rating Upsert/Delete + OpenAPI Contract (Target Modul: `backend/`, `docs/api/openapi.json`) — Status: Selesai (Issue #37)
- [ ] **Fase 2 (`E3-S2b`):** Frontend Next.js Halaman Detail Game Publik (`/games/[slug]`) + Galeri Screenshot & Form Rating 5-Aspek + Tautan Kartu Katalog + Playwright Verification (Target Modul: `frontend/`) — Status: Menunggu Fase 1

## 4. Log Perjalanan, Utang Teknis, & Keputusan Penting
- **2026-12-20 (`/feature-spec E3-S2a` — Issue #37 Diterbitkan):** Memulai `E3-S2` secara *Contract-First* menjadi `E3-S2a` (Backend Schema `community_ratings`, Public Game Detail + Reviews API, dan COI Guard `RULE-06`) dan `E3-S2b` (Frontend `/games/[slug]`).
- **2026-12-20 (`E3-S2a` Selesai — Issue #37 Siap Merge):** Migrasi `community_ratings` (unique `(game_id, user_id)` + soft deletes), 5 endpoint baru (`GET /api/v1/public/games/{slug}`, `GET /api/v1/public/games/{slug}/reviews`, `GET/PUT/DELETE /api/v1/games/{slug}/community-rating*`), OpenAPI schema `PublicGameDetailResource` + `CommunityRatingResource` sinkron (`distribution` terstruktur `"5".."1"`), `pint --test` lolos, dan PHPUnit `103 passed (1,193 assertions)` pasca *Smart Triage*. Menuju `E3-S2b` (Frontend `/games/[slug]`).
