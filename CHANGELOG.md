# Changelog

All notable changes to the **Integrated Game Rating System (IGRS)** project are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-12-24

Rilis perdana MVP penuh **Integrated Game Rating System (IGRS)** mencakup seluruh 3 Epik (`E0-01` s.d. `E3-S4`), arsitektur *Decoupled Fullstack* (`Next.js 16 App Router + BFF HttpOnly`, `Laravel 11 REST API + MySQL 8.0 + Sanctum`, `Python FastAPI AI Worker`), serta kontrak OpenAPI tervalidasi.

### ✨ Fitur Baru (`feat`)

- **Epik 0 & Fondasi Sistem:**
  - Skema inti MySQL 8.0 (`22+` migrasi), master data standar klasifikasi usia Permenkominfo No. 2/2024 (`SU`, `3+`, `7+`, `13+`, `15+`, `18+`), 10 indikator konten IGRS, genre/platform, dan demo seeders (`#2`).
- **Epik 1 — Autentikasi, RBAC, & Verifikasi Studio Developer:**
  - API autentikasi Sanctum, verifikasi email signed URL, reset password, pembaruan profil & avatar, serta RBAC multi-role (`Player`, `Developer`, `Evaluator`, `Admin`) (`#3`/`#4`).
  - Lapisan BFF Next.js (`HttpOnly` SameSite=Lax cookies, validasi Origin CSRF) dan antarmuka Auth/Profile (`#5`/`#6`).
  - Alur pendaftaran studio Developer (`Pending -> Verified / Rejected`) beserta antrean verifikasi Admin dan pemblokiran *self-approval* (`#7`/`#8`, `#9`/`#10`).
  - Pengajuan game draft, *Private Asset Storage* (thumbnail/screenshot/video bukti gameplay non-publik), deklarasi konten mandiri 10 indikator, dan validasi kelengkapan sebelum submit (`#11`/`#12`, `#13`/`#14`).
- **Epik 2 — Orkestrasi AI Asinkron, Evaluator Workbench, Notifikasi, & Tata Kelola Admin:**
  - Pipeline *Async AI Pre-Rating* antara Laravel Queue dan Python FastAPI micro-worker (`HMAC` + `correlation_id`, idempotensi, fallback `ai_unavailable`, batas pemisahan otoritas `RULE-01` & `RULE-04`) (`#15`/`#16`).
  - Antrean Evaluator (`/evaluator/queue`) dan Split-Screen Workbench (`/evaluator/reviews/[id]`) dengan media player bukti privat, tab AI Pre-Rating, penilaian 10 indikator manual, dan penerbitan keputusan resmi (`Approved` / `Revision Required` / `Rejected`) (`#17`/`#18`, `#19`/`#20`).
  - Manajemen versi game (`Initial Release`, `Minor Patch`, `Content Update`), alur revisi berulang, penguncian field immutable, dan kontrol visibilitas rilis (`Released`/`Unreleased`) (`#21`/`#22`, `#23`/`#24`).
  - Pusat notifikasi in-app (`NotificationBell`), Hub Studio Developer (`/developer`), dan pelacak progres pengajuan (`/developer/submissions/[id]`) (`#25`/`#26`, `#27`/`#28`).
  - Dashboard Administrator (`/admin`), pengelolaan peran & Soft Delete/Restore pengguna (`/admin/users`), pengaturan kategori & indikator IGRS (`/admin/settings`), serta penjelajah log audit append-only (`/admin/audit-logs`) (`#29`/`#30`, `#31`/`#32`).
- **Epik 3 — Etalase Publik, Komunitas, Moderasi, & Hardening:**
  - Landing showcase (`/`), Katalog Game Publik (`/games`) dengan pencarian, filter multi-kriteria & URL-encoded `age_category[]`, Panduan IGRS (`/rating-guide`), FAQ (`/about`), dan stream cover rilis publik (`#33`/`#34`, `#35`/`#36`).
  - Halaman Detail Game Publik (`/games/[slug]`) dengan pemisahan tegas Klasifikasi Resmi IGRS vs Rating Komunitas 5-aspek (`RULE-01`), ulasan tertulis, dan *Conflict of Interest Guard* (`RULE-06`) (`#37`/`#38`, `#39`/`#40`).
  - Alur partisipasi komunitas terintegrasi: halaman masukan konten & pelaporan (`/games/[slug]/feedback`), Hub Aktivitas Pemain (`/dashboard`), panel tindak lanjut masukan konten Evaluator (`/evaluator`), dan antrean moderasi laporan Admin (`/admin/reports`) dengan Soft Delete ulasan terlapor (`#41`/`#42`, `#43`/`#44`).

### 🔒 Keamanan & Audit Mutu (`security` / `chore`)

- Zero file rahasia atau `.env` yang ter-track di Git; hanya templat `.env.example` dan `.env.testing.example` yang disinkronkan (`#45`).
- Perlindungan aset bukti evaluasi & game privat melalui proxy endpoint terotorisasi tanpa eksposur langsung path disk (`RULE-05`).
- Verifikasi lintas stack hijau penuh (`v1.0.0`): PHPUnit `108/108` (`1,314 assertions`), Pint `passed`, Python `ruff` & `pytest` `6/6`, Frontend ESLint + `tsc` + Vitest, production `next build`, dan Playwright E2E `24/24` pada viewport `desktop-1280x680` dan `mobile-375x667`.
