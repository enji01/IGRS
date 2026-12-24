# DEVELOPMENT ROADMAP — Integrated Game Rating System (IGRS)

> **Kompas Eksekusi & Urutan Kerja**  
> **Sumber Kebenaran Bisnis, Aktor, Aturan (`RULE-N`), & Fitur Ditunda (`Non-Goals`):** [PRD.md](./PRD.md)  
> **Sumber Kebenaran Arsitektur Teknis:** [.agents/rules/ARCHITECTURE.md](./.agents/rules/ARCHITECTURE.md)  
> **Sumber Kebenaran Sistem Visual:** [.agents/rules/DESIGN.md](./.agents/rules/DESIGN.md)

---

## ⚡ Epik 0: Pra-Sprint & Bootstrap Lingkungan
> ⚡ **Mode Bootstrap:** Item di Epik 0 tidak perlu melalui SOP `/feature-spec`–`/review`. Cukup minta AI mengeksekusinya langsung lalu commit ke `main` sebelum memulai Epik 1.

- [x] **E0-01** `[Manual/Setup]` Eksekusi `ONBOARDING.md` (verifikasi Python 3.8+, PHP/Composer, Node.js, MySQL 8.0, serta konfigurasi MCP/LSP lokal).
- [x] **E0-02** Inisialisasi kerangka repositori (*Laravel REST API + Next.js Frontend + Python FastAPI AI skeleton*), setup *OpenAPI Spec Exporter* (`docs/api/openapi.json`), serta kalibrasi final `.agents/rules/DESIGN.md` & `design-tokens.css` (*Civic Tech / Regulatory Slate*).

---

## 🧱 Epik 1: Fondasi Aplikasi, Auth/RBAC & Pengajuan Dasar *(Foundational — Memblokir Epik 2+)*
> 🛡️ **Mulai Epik 1–3:** Setiap item **WAJIB** masuk melalui `/feature-spec` (tautkan nomor `(Issue #X)`) dan hanya boleh dicentang `- [x]` setelah lulus `/review`.

- [x] **E1-S1** *(Blocking Prerequisite)* **[Covers: FR-01, RULE-02]** — Inisialisasi skema database relasional inti, master 6 kategori usia IGRS Indonesia (`SU`, `3+`, `7+`, `13+`, `15+`, `18+`) + indikator konten, serta seeder akun demo per peran (Issue #1).
- [x] **E1-S2** *(Depends: E1-S1)* **[Covers: FR-02, FR-03, RULE-05]** — Autentikasi (registrasi, login/logout, verifikasi email, reset password), profil akun, dan penegakan *multi-role RBAC* (`Guest, Player, Developer, Evaluator, Administrator` + `System / AI Worker`) di backend API — *(Prasasti: `docs/epics/epic-01-auth-rbac.md`)*.
  - [x] **E1-S2a** Backend Sanctum Auth, Verifikasi Email, Reset Password, Profil API & Multi-Role RBAC (Issue #3)
  - [x] **E1-S2b** Frontend Next.js Auth, Verifikasi Email, Reset Password & Profile UI (Issue #5)
- [x] **E1-S3** *(Depends: E1-S2)* **[Covers: FR-04, RULE-07, RULE-12]** — Pendaftaran Profil Developer (`/developer/register`) dan Antrean Verifikasi Developer oleh Admin (`/admin/developers`) sebagai gerbang izin submit beserta pencatatan log audit — *(Prasasti: `docs/epics/epic-01-developer-verification.md`)*.
  - [x] **E1-S3a** Backend Developer Profile Registration, Admin Verification Queue API, Role Grant & OpenAPI Contract (Issue #7)
  - [x] **E1-S3b** Frontend Next.js `/developer/register`, `/admin/developers` UI & BFF Route Handlers (Issue #9)
- [x] **E1-S4** *(Depends: E1-S3)* **[Covers: FR-05, FR-06, RULE-09, RULE-10, RULE-11, RULE-12]** — *3-Step Game Submission Wizard* (`/developer/submissions/[id]/edit`: info game & *changelog*, upload aset privat terotorisasi RBAC, deklarasi konten), simpan *Draft*, *Hard Delete* khusus *Draft*, dan tombol *Submit* — *(Prasasti: `docs/epics/epic-01-game-submission.md`)*.
  - [x] **E1-S4a** Backend Game Draft, Submission Wizard API, Private Asset Storage/Streaming, Content Declaration, Submit State Machine & OpenAPI Contract (Issue #11)
  - [x] **E1-S4b** Frontend Next.js `/developer/games`, *3-Step Submission Wizard* (`/developer/submissions/[id]/edit`) & BFF/Upload Layer (Issue #13)
- **🏁 Checkpoint Demo Epik 1:** Pengguna dapat mendaftar & login sesuai peran, Admin dapat menyetujui profil Developer baru, dan Developer terverifikasi dapat menyimpan *Draft*, mengunggah screenshot/video ke penyimpanan privat, serta menekan *Submit* pengajuan game.

---

## 🛠️ Epik 2: Mesin AI Async, Meja Kerja Evaluator & Tata Kelola Dapur *(Riskiest Path First)*
- [x] **E2-S1** *(Depends: E1-S4 — Riskiest Path First)* **[Covers: FR-07, RULE-01, RULE-04, RULE-09, RULE-12]** — Integrasi *Async AI Pre-Rating Pipeline* (`Laravel Queue ➔ Python FastAPI Service`) untuk analisis teks + screenshot, *confidence score*, referensi gambar pemicu, *auto-retry*, dan *fallback* `AI Unavailable` (Issue #15).
- [x] **E2-S2** *(Depends: E2-S1)* **[Covers: FR-08, FR-09, RULE-01, RULE-02, RULE-09, RULE-10, RULE-12]** — Antrean Evaluator (`/evaluator/queue`) dan *Unified Split-Screen Review Workbench* (`/evaluator/reviews/[id]`: aset privat, pemutar video manual, bukti AI, *manual assessment* IGRS, keputusan resmi, dan *decision history*) — *(Prasasti: `docs/epics/epic-02-evaluator-workbench.md`)*.
  - [x] **E2-S2a** Backend Evaluator Queue, Workbench API, Manual Assessment, Rating Decisions & OpenAPI Contract (Issue #17)
  - [x] **E2-S2b** Frontend Next.js `/evaluator/queue`, *Unified Split-Screen Review Workbench* (`/evaluator/reviews/[id]`) & BFF Layer (Issue #19)
- [x] **E2-S3** `[P]` *(Depends: E2-S2)* **[Covers: FR-10, FR-11, RULE-03, RULE-08, RULE-09, RULE-12]** — Alur `Revision Required` & pengajuan perbaikan Developer, *Game Version Management* (`v1.0 ➔ v2.0`, pemisahan `Minor Patch` vs `Content Update`), serta kontrol status tayang `Unreleased` vs `Released` menjaga `v1.0` tetap tayang saat `v2.0` direview — *(Prasasti: `docs/epics/epic-02-version-revision-management.md`)*.
  - [x] **E2-S3a** Backend Revision Resubmission, Game Version Management (`Minor Patch` vs `Content Update`), Release Visibility API & OpenAPI Contract (Issue #21)
  - [x] **E2-S3b** Frontend Next.js Version Management, Revision Flow & Release Toggle UI + BFF Layer (Issue #23)
- [x] **E2-S4** `[P]` *(Depends: E2-S2)* **[Covers: FR-10, FR-12, RULE-09]** — Sistem Notifikasi *In-App* lintas peran (AI selesai, minta revisi, keputusan terbit, laporan masuk) dan halaman *Submission Tracker & AI Result* Developer (`/developer/submissions/[id]` + `/developer` + `/developer/games`) — *(Prasasti: `docs/epics/epic-02-notifications-tracker.md`)*.
  - [x] **E2-S4a** Backend `in_app_notifications`, Cross-Role Event Triggers, Developer Submission Tracker & Studio Dashboard API + OpenAPI Contract (Issue #25)
  - [x] **E2-S4b** Frontend Next.js In-App Notification Center, Developer Hub (`/developer`) & Submission Tracker (`/developer/submissions/[id]`) + BFF Layer (Issue #27)
- [x] **E2-S5** `[P]` *(Depends: E1-S2)* **[Covers: FR-03, FR-13, FR-18, RULE-02, RULE-05, RULE-11, RULE-12]** — Panel Admin Tata Kelola: *Admin Dashboard* (`/admin`), *User & Multi-Role Management* (`/admin/users`), *System Settings* IGRS (`/admin/settings`), *Immutable Audit Logs* (`/admin/audit-logs`), dan penegakan *Soft Delete* — *(Prasasti: `docs/epics/epic-02-admin-governance.md`)*.
  - [x] **E2-S5a** Backend Admin Governance Dashboard, IGRS System Settings, Immutable Audit Logs Explorer, & User Soft-Delete API + OpenAPI Contract (Issue #29)
  - [x] **E2-S5b** Frontend Next.js Admin Panel (`/admin`, `/admin/users`, `/admin/settings`, `/admin/audit-logs`) + BFF Layer (Issue #31)
- **🏁 Checkpoint Demo Epik 2:** Seluruh siklus klasifikasi internal berjalan *end-to-end*: pengajuan diproses AI secara asinkron (atau *fallback* `AI Unavailable`), Evaluator meninjau bukti di *split-screen workbench*, meminta revisi atau menerbitkan klasifikasi resmi IGRS lintas versi, dan seluruh aktivitas tercatat di audit log.

---

## 🚀 Epik 3: Etalase Publik, Ekosistem Komunitas, Hardening & Rilis (`/ship`)
- [x] **E3-S1** *(Depends: E2-S3)* **[Covers: FR-14, RULE-02, RULE-03]** — Landing Page (`/`), Katalog Game Publik + *Live Search & Multi-Filter IGRS* (`/games`), halaman Panduan Klasifikasi IGRS (`/rating-guide` + penafian simulasi), dan FAQ (`/about`) — *(Prasasti: `docs/epics/epic-03-public-showcase-catalog.md`)*.
  - [x] **E3-S1a** Backend Public Game Catalog, IGRS Rating Guide, & Released Cover Asset Stream API + OpenAPI Contract (Issue #33)
  - [x] **E3-S1b** Frontend Next.js Landing Page (`/`), Katalog Game Publik (`/games`), Panduan IGRS (`/rating-guide`), & FAQ (`/about`) (Issue #35)
- [x] **E3-S2** *(Depends: E3-S1)* **[Covers: FR-15, FR-16, RULE-01, RULE-03, RULE-06]** — Halaman Detail Game Publik (`/games/[slug]`) yang memisahkan *Official Age Classification* + indikator konten dari *Community Rating* 5-aspek, serta Form Rating & Ulasan tertulis (*conflict-of-interest guard* anti-*self-rating* & batas 1 per game) — *(Prasasti: `docs/epics/epic-03-game-detail-community-ratings.md`)*.
  - [x] **E3-S2a** Backend DB `community_ratings`, Public Game Detail & Reviews API, + COI Guard & Rating Upsert API + OpenAPI Contract (Issue #37)
  - [x] **E3-S2b** Frontend Next.js Halaman Detail Game Publik (`/games/[slug]`) & Community Rating Form + BFF Layer (Issue #39)
- [x] **E3-S3** `[P]` *(Depends: E3-S2)* **[Covers: FR-17, RULE-01, RULE-06, RULE-11, RULE-12]** — Alur *Community Content Feedback* & *Report Game/Review* (`/games/[slug]/feedback`), Hub Aktivitas Player (`/dashboard`), tinjauan *Content Feedback* di Evaluator (`/evaluator`), dan Antrean Moderasi Laporan di Admin (`/admin/reports`) — *(Prasasti: `docs/epics/epic-03-community-feedback-moderation.md`)*.
  - [x] **E3-S3a** Backend DB `content_feedbacks` & `community_reports`, Player Activity & Moderation APIs + OpenAPI Contract (Issue #41)
  - [x] **E3-S3b** Frontend Next.js `/games/[slug]/feedback`, Player Activity Hub (`/dashboard`), Evaluator Content Feedback (`/evaluator`), & Admin Moderation (`/admin/reports`) + BFF Layer (Issue #43)
- [x] **E3-S4** *(Depends: E3-S3)* **[Covers: FR-18, RULE-01, RULE-05, RULE-10, RULE-11]** — Verifikasi *end-to-end*, Audit Keamanan (*RBAC, Private Storage, Soft Delete*), Uji Visual Playwright multi-viewport (`1280×680` & `375×667`), dan kesiapan rilis portofolio (`/ship`) (Issue #45).
- **🏁 Checkpoint Demo Epik 3:** Seluruh platform IGRS (~23 rute terpadu) siap didemokan dan diuji penuh bersama teman-teman dari halaman publik, komunitas, developer, evaluator, hingga administrator.

---

## 🤝 Execution Order & Parallel Strategy
1. **Fase Blocking (Berurutan Wajib):** Tuntaskan **Epik 0 (`E0-01`–`E0-02`)** dan **Epik 1 (`E1-S1`–`E1-S4`)** secara berurutan agar skema DB, autentikasi multi-role, OpenAPI contract, dan penyimpanan aset privat stabil.
2. **Riskiest Path First di Epik 2:** Kerjakan **`E2-S1` (Async AI Queue + Python FastAPI)** paling awal di Epik 2 agar risiko integrasi lintas-layanan tervalidasi dini, sebelum melaju ke *Evaluator Workbench* (`E2-S2`).
3. **Jalur Paralel / Modular (`[P]`):** Setelah `E2-S2` selesai, story bertanda `[P]` (`E2-S3`, `E2-S4`, `E2-S5`, dan `E3-S3`) berdiri di domain modul masing-masing sehingga aman dikerjakan terpisah pada branch fitur terisolasi tanpa konflik skema inti.
