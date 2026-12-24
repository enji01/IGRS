# Demo Cheat Sheet & Release Readiness — IGRS `v1.0.0` (`E3-S4`)

> Dokumen ringkas siap pakai untuk presentasi demo aplikasi dan verifikasi rilis portofolio `Integrated Game Rating System (IGRS)`.

---

## 1. Elevator Pitch (30 Detik)
**Integrated Game Rating System (IGRS)** adalah platform web *full-stack* terpusat yang mensimulasikan sistem klasifikasi usia game digital mengacu pada standar Permenkominfo No. 2/2024 (`SU` s.d. `18+`). Arsitekturnya memisahkan Next.js App Router (beserta lapisan BFF cookie `HttpOnly` & CSRF guard) dari Backend Laravel 11 REST API + MySQL 8.0 dan Micro-Worker AI berbasis Python FastAPI untuk pra-analisis teks dan screenshot secara asinkron. Seluruh siklus—dari pengajuan studio, penyimpanan aset privat, evaluasi manual Split-Screen Evaluator, etalase publik, hingga moderasi komunitas—telah teruji otomatis penuh dan bebas kebocoran rahasia.

---

## 2. Skenario Demo Live 3 Menit (Alur Klik Aman)
1. **Guest & Publik (`/`, `/games`, `/games/arena-samudra-18`, `/rating-guide`):**
   - Tunjukkan katalog dengan filter usia (`18+`) dan halaman detail game yang memisahkan tegas badge **Klasifikasi Resmi IGRS** (`RULE-01`) dari **Rating Komunitas 5-Aspek**.
   - Tunjukkan `/games/pendekar-majapahit-e2e` yang belum rilis mengembalikan halaman 404 seragam (*Anti-Oracle*).
2. **Player (`player@example.com`):**
   - Beri rating 5-aspek & ulasan pada game terbit.
   - Klik **Kirim Masukan Konten / Laporkan Game** menuju `/games/arena-samudra-18/feedback`, kirim 1 masukan indikator konten dan 1 laporan ulasan, lalu tunjukkan statusnya di Hub Aktivitas `/dashboard`.
3. **Developer Studio (`developer@example.com`):**
   - Buka `/developer` dan `/developer/games`, tunjukkan **3-Step Submission Wizard** beserta *Private Asset Storage* (hanya bisa diakses lewat `/api/assets/[id]`), serta Submission Tracker (`/developer/submissions/[id]`).
4. **Evaluator IGRS (`evaluator@igrs.test`):**
   - Buka `/evaluator/queue` -> `/evaluator/reviews/[id]` untuk menunjukkan **Split-Screen Workbench**: video/screenshot privat di satu sisi dan panel AI Pre-Rating (`Preliminary`) + 10 indikator manual di sisi lain.
   - Buka `/evaluator` untuk menindaklanjuti masukan konten dari pemain.
5. **Administrator (`admin@example.com`):**
   - Buka `/admin`, `/admin/developers` (antrean verifikasi studio), `/admin/reports` (moderasi laporan dengan opsi *Soft Delete* ulasan pelanggar), `/admin/settings` (pengaturan IGRS), dan `/admin/audit-logs` (*append-only audit trail*).

---

## 3. Hasil Audit Keamanan & Secret Hygiene (`v1.0.0`)
- **Secret Hygiene:** `git ls-files "*env*"` hanya mencatat berkas templat (`.env.example`, `.env.testing.example`). Zero `.env` / `.env.local` / `mcp_config.json` ter-track di Git; pemindaian pola token/API key pada `backend/`, `frontend/src/`, `ai-service/app/` menemukan `0` hardcoded secrets.
- **RBAC & COI (`RULE-06`, `RULE-11`):** Diverifikasi di PHPUnit (108 test, 1,314 assertions), Vitest BFF/UI tests, dan Playwright RBAC guard checks.
- **Private Storage (`RULE-05`):** Aset non-publik hanya mengalir via BFF `/api/assets/[id]` dan Laravel signed/authorized endpoints; URL disk internal dan pagination `links`/`meta.path` dibersihkan dari respons publik/BFF.
- **Multi-Viewport Visual:** `24/24` skenario Playwright lulus pada `desktop-1280x680` dan `mobile-375x667` dengan nol *console error* dan nol *horizontal overflow*.

---

## 4. Checklist Deployment Produksi
- **Frontend (`frontend/`):** Set `LARAVEL_API_URL`, `NEXT_PUBLIC_APP_URL`, bangun dengan `npm run build`, jalankan `npm start`.
- **Backend (`backend/`):** Isi `backend/.env` dari `backend/.env.example` (`APP_KEY`, `DB_*`, `SANCTUM_STATEFUL_DOMAINS`, `AI_SERVICE_URL`, `AI_SERVICE_SHARED_SECRET`), jalankan `php artisan migrate --force`, jalankan queue worker (`php artisan queue:work`).
- **AI Worker (`ai-service/`):** Isi `ai-service/.env` dari `ai-service/.env.example`, jalankan `uvicorn app.main:app --host 0.0.0.0 --port 8001`.
