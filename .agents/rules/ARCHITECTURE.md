---
trigger: model_decision
description: "Load whenever designing features, modifying core/database/auth/API/state architecture, checking system actors or third-party integrations, or recording Architecture Decision Records (ADR) for Integrated Game Rating System (IGRS)."
---
<!-- forge_meta: version="3.6.0" forged_at="2026-12-12" project="Integrated Game Rating System (IGRS)" updated_at="2026-12-12" -->
# ARCHITECTURE BLUEPRINT: Integrated Game Rating System (IGRS)

> Dokumen ini memetakan rancangan makro sistem. Seluruh tiket dan fitur yang digarap melalui `/feature-spec` wajib berkiblat pada fondasi arsitektur di dokumen ini.

## 1. Peta Aktor & Peran (Role-Based Access)
5 Role Manusia + 1 System Actor dengan dukungan multi-role RBAC dan conflict-of-interest guard: (1) Guest (katalog game Classified+Released, detail game, panduan IGRS); (2) Player (terverifikasi email; rating 5-aspek, ulasan, Content Feedback & Report Game — mencakup fungsi Community); (3) Developer (profil studio disetujui Admin; Draft/Submit game & versi, upload aset privat, lihat AI Pre-Rating milik sendiri, revisi); (4) Evaluator (antrean review, Split-Screen Workbench, tinjau aset privat/video manual/bukti AI/Content Feedback, minta revisi, tetapkan Official Age Classification); (5) Administrator (verifikasi Developer, manajemen user & multi-role, konfigurasi IGRS, moderasi laporan ulasan/spam, audit logs); (6) System / AI Worker (eksekusi background AI job, auto-retry, fallback AI Unavailable, & automated audit logging).

## 2. Desain Sistem & Infrastruktur
- **Pendekatan Arsitektur:** Decoupled API-First Modular Monolith + Async AI Worker: Laravel menjadi Single Source of Truth untuk seluruh aturan bisnis (RULE-01–RULE-12), RBAC Policy, state machine transisi status pengajuan, manajemen versi (Minor Patch vs Content Update), dan penulisan Immutable Audit Logs dalam DB Transaction; Next.js mengonsumsi REST API Laravel sesuai kontrak OpenAPI; Python FastAPI berjalan terisolasi via Laravel Queue HTTP/Worker dengan graceful degradation (status AI Unavailable).
- **Pola Komunikasi (FE/BE):** Strict Decoupled Contract-First Separation: Frontend Next.js (React/TypeScript) bertanggung jawab murni atas rendering ~23 rute terpadu (Etalase Publik, Player Hub, 3-Step Submission Wizard, Unified Split-Screen Evaluator Workbench, Admin Panel) dan state UI tanpa menyimpan logika otorisasi atau transisi status bisnis; seluruh validasi input, otorisasi kepemilikan, dan aturan RBAC ditegakkan di Backend Laravel API dengan kontrak docs/api/openapi.json.

## 3. Lapisan Keamanan & Autentikasi
Defense-in-Depth Security: Laravel Sanctum token authentication dengan verifikasi email & rate-limited login; Multi-Role RBAC Middleware + Laravel Policies di setiap endpoint (backend-enforced); Private Asset Storage via endpoint/signed URL terotorisasi (mencegah kebocoran game Unreleased); validasi MIME/ekstensi/ukuran upload; Conflict-of-Interest Guard (blokir self-rating Developer/Evaluator); Soft Delete untuk entitas berjejak audit (Hard Delete hanya untuk Draft); serta Append-Only Immutable Audit Logs.

## 4. Penanganan Celah Bisnis & Edge Cases
Seluruh 5 celah bisnis terkunci di PRD.md (RULE-01–RULE-12): (1) Standar usia mengacu IGRS Indonesia SU/3+/7+/13+/15+/18+ dengan disclaimer simulasi; (2) Game Unreleased disembunyikan penuh dari publik & versi v1.0 tetap tayang saat v2.0 direview; (3) AI MVP dibatasi Teks + Screenshot asinkron dengan fallback AI Unavailable (video/audio ditinjau manual Evaluator); (4) Multi-role dengan larangan tegas self-rating & maks 1 rating/ulasan per game; (5) Profil Developer wajib Verified Admin sebelum Submit & update versi dipisah antara Minor Patch (cek ringan) vs Content Update (alur penuh).

*(Catatan Sumber Kebenaran Bisnis: Rincian lengkap aturan bisnis `RULE-N`, kamus istilah `Glossary`, `User Journeys (UJ-N)`, batas `Non-Goals`, dan log revisi bisnis `BDR` hidup di berkas **`PRD.md`** di root proyek—dokumen ini fokus pada arsitektur teknis & ADR.)*

## 5. Integrasi Eksternal & Layanan Pihak Ketiga
MySQL 8.0 (utama via Laragon), Redis / Database Queue untuk background AI job, Private File Storage (Local Private Disk / MinIO S3-compatible), Python FastAPI AI Service terintegrasi ke Vision/LLM API eksternal (dengan mock/retry/fallback), Dedoc Scramble OpenAPI exporter di Laravel, serta Playwright & Penpot MCP untuk verifikasi UI.

## 6. Protokol Perubahan Arsitektur (Architecture Decision Records / ADR)
Dokumen ini bukan artefak statis mati. Jika dalam perjalanan pengembangan terjadi perubahan arsitektur fundamental (misal penggantian library/framework, perubahan pola state management, migrasi autentikasi, atau penambahan integrasi infrastruktur baru), tim dan AI **WAJIB** mencatatnya dalam bentuk ADR di bagian bawah dokumen ini.

AI dan Developer **DILARANG KERAS** merombak arsitektur sistem secara diam-diam tanpa mencatat riwayat keputusan ADR!

### Format Entri ADR:
Setiap keputusan arsitektur baru dicatat secara berurutan kronologis menggunakan format baku:

```markdown
### [ADR-YYYY-MM-DD]: <Judul Keputusan Singkat>
- **Status:** [Disahkan / Digantikan]
- **Konteks & Masalah:** <Mengapa perubahan ini diperlukan?>
- **Pilihan yang Dipertimbangkan:** <Daftar opsi yang dievaluasi beserta trade-off-nya>
- **Keputusan:** <Solusi yang dipilih dan disahkan oleh Tech Lead>
- **Konsekuensi & Dampak:** <Dampak positif, harga teknis/trade-off, dan area berkas yang terdampak>
```

<!-- ADR_LOG_START -->
<!-- Catatan: Entri ADR baru ditambahkan tepat di bawah baris ini oleh tim saat evolusi sistem berlangsung. -->
<!-- ADR_LOG_END -->

