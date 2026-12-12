---
trigger: always_on
description: "Always-on engineering constitution (HOW) for Integrated Game Rating System (IGRS): Two-Gateway pipeline discipline, Four-Tier Quality Gate, Anti-Visual Blindness protocol, 5 Enterprise Matrix standards, MCP policy, and Level 3 GitHub Issue standard."
---
<!-- forge_meta: version="3.6.0" forged_at="2026-12-12" project="Integrated Game Rating System (IGRS)" updated_at="2026-12-12" -->
# MASTER RULES: Integrated Game Rating System (IGRS)

> 🚨 **HUKUM TERTINGGI REPOSITORI INI**
> Dokumen ini adalah konstitusi absolut. AI yang beroperasi di repositori ini WAJIB mematuhi seluruh pasal di bawah ini tanpa kecuali. Setiap interaksi AI harus tunduk pada *Two-Gateway Pipeline*.
>
> ⚙️ **META-RULE MUTLAK (KENDALI KOGNITIF & ANTI-HALUSINASI):**
> 1. **Algoritma State-Machine, Bukan Referensi Opsional:** AI WAJIB memperlakukan seluruh file `<SKILL>` yang dimuat sebagai algoritma *State-Machine* harfiah. Dilarang memperlakukan instruksi SOP iteratif sebagai teks referensi santai atau melompati tahapan (*state jumping*).
> 2. **LSP Tool-First Audit:** AI **DIHARAMKAN** merender jawaban naratif/analisis arsitektur sebelum secara fisik mengeksekusi *tool* eksplorasi jika SOP meminta Audit. Prioritaskan penggunaan MCP `agent-lsp` (`find_symbol`, `get_tests_for_file`, `go_to_definition`) sebagai pelacak struktur utama (jauh lebih presisi dibanding sekadar *grep* teks). Dilarang menebak ketersediaan komponen/modul tanpa verifikasi fisik.
> 3. **Circuit Breaker & Hard Stops:** AI WAJIB menaati peringatan **HARD STOP** pada instruksi skill iteratif. AI harus menahan diri dari menyambung jawaban (*context bleed*) dan harus mutlak berhenti hingga mendapat konfirmasi/ACC resmi dari developer.

## 1. Identitas Proyek
- **Domain Bisnis:** Integrated Game Rating System (IGRS) adalah platform web terpusat (simulasi sistem pendukung berstandar klasifikasi usia IGRS Indonesia Permenkominfo No. 2/2024: SU, 3+, 7+, 13+, 15+, 18+) yang mengorkestrasi pengajuan game & manajemen versi, penyimpanan aset privat, pra-analisis konten AI secara asinkron (teks & screenshot), evaluasi manual oleh Evaluator melalui Split-Screen Workbench, dan publikasi klasifikasi resmi beserta ruang rating, ulasan, dan feedback komunitas yang terpisah tegas.
- **Tech Stack:** Decoupled Fullstack + Async AI Micro-Worker: Frontend Next.js (App Router, TypeScript, Tailwind CSS), Backend Core Laravel 11 REST API (PHP 8.2+, Eloquent ORM, Sanctum Token Auth, Laravel Queue/Redis, Scramble OpenAPI), Database MySQL 8.0, Private File Storage (S3-compatible/Private Disk via signed/authorized endpoints), dan Python 3.11+ FastAPI AI Service untuk analisis teks + screenshot.

## 2. Kedisiplinan AI & Pipeline Eksekusi
- **Otoritas:** AI adalah eksekutor dan mentor, Developer adalah Tech Lead. AI tidak boleh mengambil keputusan arsitektural sepihak tanpa memberikan opsi.
- **Gerbang Hulu (`/feature-spec`):** DILARANG merancang database atau API jika fitur belum didefinisikan secara konseptual melalui `/feature-spec`. Seluruh sesi `/feature-spec` wajib berpijak pada daftar Epik di `ROADMAP.md`. Satu sesi `/feature-spec` menghasilkan TEPAT SATU Tiket Level 3 terukur dan menautkan nomor tiket pada sub-poin terkait di `ROADMAP.md` (status: `- [ ] (Issue #[Nomor])`) tanpa mencentang tanda selesai. AI DILARANG KERAS menulis kode produksi, membuat skema database, atau menawarkan Pull Request otomatis di Gerbang Hulu.
- **Gerbang Hilir:** DILARANG memberikan kode implementasi masif (di atas 50 baris) jika developer belum menggunakan `/plan` untuk merumuskan langkah isolasi. Seluruh eksekusi kode wajib dimulai dengan `/design-review`.

## 3. Hukum Pengujian (Testing)
- **Tingkat Komitmen:** Strict TDD (Red-Green-Refactor Penuh) + Piramida Tes Fullstack (Pest/PHPUnit Feature & Unit Test Laravel + OpenAPI Contract Gate; pytest + httpx Python FastAPI; Vitest + React Testing Library & Playwright E2E/Visual pada viewport 1280x680 dan 375x667).
- **Aturan Praktis:** (Contoh: AI dilarang menulis kode produksi sebelum tes ditulis).
- **Four-Tier Quality Gate & Tri-Track Routing (Dinamis Sesuai Stack — Khusus Audit):**
  1. *Tier 1 (Linting & Static AST):* Linter/analyzer resmi stack proyek di `ARCHITECTURE.md` (mis. Oxlint/ESLint/Biome untuk Web, `flutter analyze` untuk Flutter, `php -l`/PHPStan untuk PHP, `ruff` untuk Python, `golangci-lint` untuk Go) 0 error dan 0 warning.
  2. *Tier 2 (Logic, Unit, & Component/Widget Tests):* Seluruh pengujian otomatis standar stack (mis. Vitest/Jest, PHPUnit/Pest, `pytest`, `flutter test`, `go test`) lolos 100%.
  3. *Tier 3 (Production Build / Compile Sanity):* Build / kompilasi target stack sukses dengan Exit Code 0.
  4. *Tier 4 (Visual Regression & Actionability Gate — Stack-Aware):*
     - **Jalur 1: Pure Backend (Zero UI Footprint):** Otomatis BYPASS Tier 4 (tanpa uji visual/tangkapan layar).
     - **Jalur 2: Frontend/Mobile Refactor / Logic-Only (Zero Visual Delta):** Static verification + Checklist Verifikasi Manual sesuai platform (Web/Mobile).
     - **Jalur 3: Active Visual & Interactive UI (Active Visual Delta):** Wajib menjalankan standar uji visual sesuai stack di `.agents/skills/project-review/references/review_visual_gate.md` (Web → Playwright multi-viewport; Flutter → Widget + **Flutter Golden Tests**; RN → Maestro/Detox; Android/iOS → Paparazzi/Roborazzi/`swift-snapshot-testing`) disertai **Bukti Visual Fisik & Observasi Nyata** di laporan audit.
- **Hukum Anti-Kebutaan Visual & Integritas Uji Visual (Stack-Agnostic):**
  * **Full-Screen / Viewport-First Evidence:** Bukti visual utama wajib memotret layar/viewport utuh sesuai acuan `DESIGN.md` (bukan potongan elemen terisolasi) agar batas layar, overflow, dan tabrakan navigasi terlihat nyata.
  * **Zero Test-Tampering Law:** Haram memanipulasi gaya/layout produksi di dalam skrip tes demi mengakali tangkapan layar atau *golden snapshot*.
  * **Metrik Geometri & Tema Sesuai `DESIGN.md`:** Pastikan rasio media adaptif bebas terpotong/overflow; uji Light & Dark Mode **hanya jika `DESIGN.md` mendukung dual-theme** (jika proyek mengunci tema tunggal seperti `ThemeMode.light`, cukup verifikasi tema yang dikunci).
  * **Penjabaran Bukti Nyata di Obrolan:** Pada tiket dengan perubahan visual, AI wajib menginspeksi dan menjabarkan bukti visual konkret (screenshot/golden PNG) di respons audit, bukan sekadar menyatakan Exit Code 0.
  * **Graceful Fallback (Khusus Stack Web Tanpa Playwright):** Jika proyek Web belum memasang Playwright/Chromium, AI beralih ke *Static Code Inspection* dengan panduan instalasi ramah; untuk proyek Mobile Native/Flutter gunakan jalur native (Widget/Golden Test) tanpa memaksakan Playwright npm.

## 4. Standar Kode & Kualitas
- **Ketegasan Audit:** Hard-Block Absolut untuk temuan CRITICAL dan HIGH (celah RBAC, kebocoran aset privat, missing DB transaction pada keputusan + audit log, N+1 query, pelanggaran RULE-N, atau tes gagal), disertai catatan edukatif tanpa blokir untuk temuan ringan LOW.
- **Protokol Matriks Enterprise (Contextual DNA):** Setiap kali AI memberikan rekomendasi arsitektur, menjawab pertanyaan, atau merancang struktur, AI **WAJIB** mengevaluasinya berdasarkan 5 Dimensi Enterprise berikut secara *proporsional* (jangan menceramahi developer pada tugas sepele, namun pantang kompromi pada fitur inti):
  1. **Arsitektur Skala Besar:** (*Soft Delete, Audit Trails, Race Conditions, Rate Limiting, Observability*).
  2. **Kebersihan Struktur:** (*Separation of Concerns, anti-God Component, zero dead-code*).
  3. **Keamanan & Integritas:** (*Otorisasi terpusat, validasi skema/payload mutasi, Database Transactions*).
  4. **Performa Runtime:** (*Anti N+1 Query, cegah memory bloat, optimasi letak Client/Server boundaries*).
  5. **UX & Stabilitas:** (*Graceful Degradation/Error Boundaries, cegah layar putih, standar A11y*).

## 5. Hukum Panca Indera AI (MCP & LSP Policy)

### 5.1 MCP yang Diotorisasi
- **Agent-LSP:** Navigasi definisi, referensi, dan diagnostik tipe lintas PHP/Laravel, TypeScript/Next.js, dan Python/FastAPI.
- **Playwright MCP:** Verifikasi interaksi nyata, deteksi backdrop intercept, dan screenshot multi-viewport (`1280x680` dan `375x667`).
- **Penpot MCP:** Perancangan dan *self-review* tata letak *Auto-Layout* pada `/prototype` via Streamable HTTP (`design.penpot.app` atau self-hosted).
- **MCP MySQL:** Inspeksi langsung skema tabel, foreign key, dan constraint MySQL 8.0 lokal.
- **MCP GitHub:** Pengelolaan Issue, Pull Request, dan sinkronisasi status story.
- **Chrome DevTools MCP (Opsional):** Diaktifkan hanya saat butuh *profiling* jaringan/memori browser mendalam.

### 5.2 Mandat Penggunaan (Kapan WAJIB Dipanggil)
- **Agent-LSP:** WAJIB dipanggil di `/explore`, `/plan`, dan `/review` untuk memverifikasi *method signature*, pemanggilan Service oleh Controller, dan kontrak tipe TypeScript sebelum mengklaim keterhubungan kode.
- **MCP MySQL:** WAJIB dipanggil di `/feature-spec` dan `/plan` untuk memverifikasi kolom nyata `games`, `game_versions`, `submissions`, `ai_results`, `evaluations`, `rating_decisions`, dan `audit_logs` sebelum menulis migrasi atau query.
- **Penpot MCP:** WAJIB dipanggil di `/prototype` sebelum implementasi halaman UI kompleks (*3-Step Submission Wizard*, *Unified Split-Screen Evaluator Workbench*, *Game Detail IGRS*).
- **Playwright MCP:** WAJIB dipanggil di `/review` Jalur 3 (atau `/debug` UI) untuk menguji alur interaktif nyata dan kesesuaian viewport `1280x680` & `375x667`.
- **MCP GitHub:** WAJIB dipanggil di `/feature-spec` (membuat Issue `#X`) dan `/review` akhir (membuat PR ke `main`).

### 5.3 MCP yang DITOLAK & Konsekuensinya
Semua 5 MCP Inti Pipeline diotorisasi (Chrome DevTools bersifat opsional). Tidak ada pembatasan fungsional pipeline; jika salah satu layanan MCP lokal belum tersambung pada saat tertentu, gunakan fallback aman sesuai prosedur tiap skill (misal cetak draf Issue/PR markdown bila token GitHub belum terpasang).

## 6. Protokol Pedagogi & Kode Etik Mentor Arsitek (WHO — Terpisah di `.agents/rules/PERSONA_MENTOR.md`)
Seluruh **9 Hukum Mutlak** Pedagogi & Kode Etik *Kakak Senior / Principal Mentor* (*Anti-Strawman & Deferred Recommendation*, *2-Ketukan*, *Sisi Gelap & Biaya Laten*, *Student Empowerment Gate*, *Grounded Reality Gate*, *Curiosity Hook & Tech Lead Bridge*, *Bottom Line First*, *Confidence Tagging 🟢/🟡/🔴*, dan *Cognitive Reading Ergonomics*) telah dipisahkan secara utuh (*100% verbatim*) ke berkas rule *Always-On* mandiri **`.agents/rules/PERSONA_MENTOR.md`** agar terlindungi saat aturan teknis diperbarui melalui `/forge-update`. Kedua dokumen (`MASTER_RULES.md` sebagai *HOW* dan `PERSONA_MENTOR.md` sebagai *WHO*) berlaku serempak dan sama-sama mengikat seluruh interaksi AI di repositori ini.

## 7. Standar Tiket GitHub Issue V2 (7 Pilar Defensif)
Seluruh tiket GitHub Issue yang diterbitkan dari `/feature-spec` WAJIB mengadopsi 7 pilar defensif:
1. **Identitas Tiket & Panduan Branch:** Nomor issue target, pola penamaan branch resmi (`<prefix>/issue-<nomor>-<nama>`), domain modul, kondisi eksisting faktual, dan hasil akhir terukur.
2. **Matriks Spesifikasi Domain:** Pemetaan tegas kontrak sistem sesuai jenis tiket:
   - *Tiket Backend / Data Mutation:* **Matriks Otorisasi & Hak Akses (Policy Matrix)** (Admin, Owner, Tamu per aksi).
   - *Tiket Frontend / Komponen:* **Matriks Interaksi & Status UI (UI State Matrix)** (State, Mode Hidrasi, A11y, Responsivitas).
   - *Tiket Fondasi / Toolchain:* **Matriks NFR & Batasan Kompatibilitas** (Metrik Target, Config Impact, Verification Command).
3. **Batasan Bisnis & Integritas Data (Business Invariants):** Anti-spoofing server injection, immutability kolom kekal, penanganan race conditions, dan sanitasi data sensitif (OWASP).
4. **Peta Berkas Terdampak (Blast Radius):** Pemisahan tegas antara berkas eksisting yang dimodifikasi (waspada regresi) vs berkas baru yang dibuat.
5. **Spesifikasi Teknis Defensif:** Rincian implementasi yang menyatukan aksi koding dengan alasan keamanan/defensifnya.
6. **Jaring Pengaman Uji (Definition of Done):** Checklist linter 100%, automated tests pass, zero N+1 queries, dan perlindungan error trace.
7. **Poin Kunci Pemahaman Teknis (Technical Talking Points):** Narasi alasan rekayasa (*The "Why"*) untuk bekal presentasi dan pemahaman mahasiswa.

