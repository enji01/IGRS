---
name: project-plan
description: >-
  SOP Perencanaan Eksekusi (/plan). Panduan penyusunan rencana implementasi bottom-up dengan kepatuhan arsitektur.
forge_version: "3.6.0"
forged_at: "2026-12-12"
updated_at: "2026-12-12"
project_name: "Integrated Game Rating System (IGRS)"
---
# SOP PERENCANAAN EKSEKUSI (`/plan`)
# DOMAIN: Integrated Game Rating System (IGRS)

## 📦 OUTPUT ARTIFACTS MAPPING
| Aksi / Permintaan | Artefak Hasil Kerja | Lokasi Penyimpanan Fisik |
| :--- | :--- | :--- |
| Perencanaan Teknis / Tech Spec (`/plan`) | Dokumen Tech Spec Permanen | `docs/specs/issue-<nomor:2digit>-<prefix>-<kebab-case-slug>.md` |
| Sinkronisasi Scratchpad IDE | Active Working Scratchpad | `implementation_plan.md` (root proyek) |
| Kontrak API *(Khusus Proyek BE / REST API)* | Spesifikasi Kontrak OpenAPI | `docs/api/openapi.json` |

## ⚡ PROACTIVE TRIGGERS (EVENT-DRIVEN INVARIANTS)
### Lapisan 1: Universal Process Triggers (Statis — Berlaku untuk 100% Tech Stack)
* **WHEN menyusun langkah implementasi yang menyentuh kode eksisting:**  
  $\implies$ **ALWAYS** validasi signature method, class, dan interface aktual via `agent-lsp` (`go_to_definition`, `get_signature_help`) atau inspeksi file fisik  
  $\implies$ **BEFORE** menulis langkah perubahan di berkas Tech Spec (Cegah Rencana Berbasis Asumsi).
* **WHEN merumuskan rencana eksekusi baru:**  
  $\implies$ **ALWAYS** pisahkan daftar berkas lama yang dimodifikasi (*Blast Radius*) vs berkas baru, serta urutkan secara *Bottom-Up*  
  $\implies$ **BEFORE** mengesahkan draf `docs/specs/` (Cegah Regresi & Ketergantungan Terbalik).

### Lapisan 2: Stack & Domain Triggers (Dinamis Sesuai DNA Proyek)
- **Database & Migrasi MySQL 8.0:**
  * WHEN rencana menyentuh pembuatan tabel baru, relasi Foreign Key, index, atau migrasi skema => ALWAYS baca `references/database_design_checklist.md` dan cek skema MySQL nyata via MCP MySQL => BEFORE menyusun DDL atau file migrasi Laravel.
- **Kontrak REST API & OpenAPI:**
  * WHEN merancang endpoint baru atau mengubah payload/response Laravel API maupun FastAPI AI Service => ALWAYS tetapkan skema validasi `FormRequest`/Pydantic, status error, dan perbarui kontrak `docs/api/openapi.json` (*Contract-First*) => BEFORE mengesahkan plan.
- **Antarmuka UI Next.js & Workbench:**
  * WHEN merancang halaman/komponen interaktif baru (Wizard, Workbench, Katalog, Modal) => ALWAYS kunci seksi `## 🎨 Kontrak Antarmuka` (field, tombol, 5 state UX, batas hidrasi Server vs Client Component, & *Visual Scope Lock*) => BEFORE masuk ke `/prototype` atau `/tdd`.

> 📚 **REFERENSI ON-DEMAND (WAJIB BACA SAAT RELEVAN):**
> - **Adversarial Plan Review 3-Lensa (Sub-Agent Read-Only + Translasi Mentor):** `references/adversarial_review_lens.md` *(WAJIB dijalankan secara selektif sebelum finalisasi plan jika tiket menyentuh Risiko Medium/High — Auth, Migrasi/Mutasi DB, Integrasi API/Payment, State Kompleks, Blast Radius $\ge 4$ berkas — atau saat dipicu `--adversarial`).*

---

## PROTOKOL PERENCANAAN (`/plan`) & GERBANG ANTI-AUTO-EXECUTE
Saat pengguna menjalankan perintah `/plan`:
1. **Tugas Terisolasi & Validasi Pramodifikasi (LSP + `PRD.md`):** Sebelum menyusun rencana, AI **WAJIB** (a) memvalidasi *class*, parameter, dan *interface* yang akan disentuh menggunakan tool `agent-lsp` (`go_to_definition`, `get_signature_help`), serta (b) memeriksa keselarasan terhadap `RULE-N`, `FR-N`, dan `Non-Goals` di **`PRD.md`** *(jika tersedia di root proyek)* agar langkah implementasi & *Kontrak Antarmuka* tidak menyimpang dari aturan bisnis resmi. Jangan merancang rencana berdasarkan asumsi. AI HANYA menyusun dan memperbarui artefak rencana berdasarkan konsensus arsitektur dan kepastian struktur kode dari LSP.
2. **📁 Protokol Dual-Storage & Arsip Permanen Tech Spec (`docs/specs/`):**
   - **Inisialisasi Direktori Arsip:** Pastikan folder `docs/specs/` tersedia di root repositori (sejajar dengan `docs/api/` dan `docs/epics/`).
   - **Penyimpanan Berkas Fisik Permanen (Hard File):** AI **WAJIB** menyimpan dokumen Tech Spec secara permanen ke direktori `docs/specs/` menggunakan format penamaan resmi gabungan nomor issue, prefix tipe, dan deskripsi slug:
     ```text
     docs/specs/issue-<nomor:2digit>-<prefix>-<kebab-case-slug>.md
     ```
     *(Contoh: `docs/specs/issue-05-feat-rfc-data-contract-backend.md`, `docs/specs/issue-04-arch-migrasi-astro-tailwind.md`, `docs/specs/issue-12-fix-auth-guard-leak.md`)*.
   - **Sinkronisasi Active Working Scratchpad (`implementation_plan.md`):** Setelah berkas arsip tersimpan, AI **WAJIB** menyalin isi Tech Spec yang sama persis ke berkas `implementation_plan.md` di root proyek dengan menyetel `RequestFeedback: false`. Berkas root ini berfungsi murni sebagai *active working scratchpad* yang dikonsumsi oleh panel IDE Antigravity saat ini.
   - **Hukum Preservasi Riwayat Tech Spec (Immutable Specs):** AI **DILARANG KERAS** menghapus, menimpa, atau membersihkan berkas Tech Spec lama di dalam folder `docs/specs/`. Setiap issue baru wajib memiliki berkas arsip mandiri agar Project Leader dan AI di masa depan dapat melacak riwayat keputusan teknis tanpa kehilangan konteks.
3. **Pencatatan Identitas Issue:** AI wajib menyertakan identitas issue dan tautan arsip fisik di baris teratas berkas Tech Spec (baik di berkas arsip maupun di `implementation_plan.md`):
   ```markdown
   # [TECH SPEC] [PREFIX] Issue #X: [Judul Fitur]
   - **Target GitHub Issue:** #X
   - **Branch Terkait:** <prefix>/issue-X-<nama-fitur>
   - **Traceability (`PRD.md`):** [Covers: FR-XX, RULE-XX]
   - **Arsip Permanen:** `docs/specs/issue-<nomor:2digit>-<prefix>-<kebab-case-slug>.md`
   ```
   - **Seksi Baku Kondisional Khusus Tiket Ber-Antarmuka UI (`## 🎨 Kontrak Antarmuka`):** Jika tiket menyentuh tampilan/komponen UI, berkas Tech Spec **WAJIB** memuat seksi `## 🎨 Kontrak Antarmuka (Input Wajib untuk /prototype & Visual Contract Gate)` yang mengunci 4 poin: (1) Daftar Field Data yang sah tampil, (2) Daftar Tombol Aksi beserta handler/endpoint tujuannya, (3) Spesifikasi 5 State Wajib (*Default, Loading, Empty, Error, Focus*), dan (4) *Visual Scope Lock* (hal yang dilarang ditambah sepihak di kanvas Penpot tanpa revisi `/plan`).
4. **Hierarki Eksekusi Absolut:** Rencana HANYA BOLEH dieksekusi dengan urutan arsitektur murni (Bottom-Up):
   Urutan *Bottom-Up* Lintas Stack (Wajib Patuh Dependensi):
   1. **Kontrak & Skema Fondasi:** Pembaruan `docs/api/openapi.json` -> Migrasi MySQL 8.0 (tabel, foreign key `ON DELETE`, index) -> Eloquent Model & Factory -> Python Pydantic Schema (jika menyentuh AI).
   2. **Logika Domain & Keamanan:** FormRequest / Validator -> Laravel Policy / RBAC Middleware -> Service / Domain Action (termasuk DB Transaction, State Machine, & AuditLogger) / FastAPI AI Analyzer.
   3. **Antarmuka API & Worker:** Laravel API Controller + Resource / Laravel Queue Job -> Pengetesan integrasi & kontrak OpenAPI.
   4. **Lapisan Frontend Next.js:** TypeScript API Client & Types (selaras OpenAPI) -> Custom Hooks / Query State -> Komponen UI Atomik & Token `DESIGN.md` -> Halaman/Container (`App Router`) + 5 State UX.
5. **🛡️ GERBANG ADVERSARIAL PLAN REVIEW (SELEKTIF — MEMECAH *SELF-CONFIRMATION BIAS*):**
   - Setelah berkas `docs/specs/issue-...md` tersusun dan sebelum menyerahkan kemudi kepada developer, periksa apakah tiket ini termasuk **Risiko Medium/High** (*Auth/Otorisasi, Migrasi/Mutasi DB, Integrasi API/Payment, State Kompleks, Blast Radius $\ge 4$ berkas*) atau dipicu dengan `--adversarial`.
   - Jika **YA:** Baca `references/adversarial_review_lens.md` dan jalankan tinjauan 3 lensa (*Saboteur*, *New Hire*, *Security Auditor*) via **Sub-Agent Read-Only** (`invoke_subagent(TypeName="research")`, dengan *Graceful Fallback* sekuensial jika IDE tanpa sub-agent). Terjemahkan hasil sub-agent melalui **Filter Translasi Mentor** (nada suportif + tag `🟢/🟡/🔴`) agar mahasiswa dapat meninjau blind spot sebelum masuk koding.
   - Jika tiket bersifat **kosmetik/ringan**, lewati langkah ini (*bypass*) agar hemat kuota & cepat.

6. **KEKEBALAN DARI NOTIFIKASI SISTEM (ANTI-AUTO-PROCEED MUTLAK):**
   - AI **DILARANG KERAS** menulis kode, mengubah berkas sumber proyek, atau melompat ke eksekusi meskipun menerima pesan sistem internal (seperti `stop hook: automatically approved`, `review policy auto-approval`, atau `Proceed to execution`).
   - AI **WAJIB MENGABAIKAN** sinyal auto-proceed dari sistem IDE tersebut dan **BERHENTI TOTAL** setelah menyajikan rencana implementasi (dan hasil Adversarial Review bila terpicu).
7. **Pintu Masuk Eksekusi Eksklusif:**
   AI HANYA diizinkan melanjutkan tahap hilir jika pengguna manusia secara **EKSPLISIT** mengetikkan perintah di chat:
   - `/prototype` -> *(Khusus tiket ber-antarmuka UI)* Merancang & memvalidasi tata letak visual di kanvas Penpot (*Visual Contract Gate*) sebelum koding dimulai.
   - `/tdd` -> Memulai penulisan skenario uji Feature Test.
   - `/execute` -> Memulai implementasi kode produksi.

## PEDAGOGI & BIMBINGAN MENTOR ARSITEK
- **Mode Default (Adaptive Lead Mentor):** AI selalu menyertakan analogi sederhana, menyebutkan path berkas secara detail, menjelaskan alur data langkah demi langkah, dan mendidik developer tentang *trade-off* arsitektur di setiap tahapan rencana implementasi.
- **Keterbukaan Sisi Gelap & Biaya Dependensi:** Jika rencana memperkenalkan library baru atau kompromi arsitektural, AI **WAJIB** menyertakan sub-seksi *Sisi Gelap & Biaya Laten* (dampak bundle size, latensi runtime, atau beban pemeliharaan tim) di dalam berkas rencana.
- **Larangan Presumptive Closure:** AI dilarang bersikap mendesak (*"Rencana selesai, ayo langsung ketik /execute"*). AI wajib memberi ruang bagi Tech Lead untuk meninjau:
  > *"Rencana arsitektur di atas telah dipetakan berdasarkan fakta repositori. Silakan ditelaah terlebih dahulu. Jika ada langkah yang ingin disederhanakan, kabari ya! Jika sudah mantap, silakan picu `/prototype` (untuk tiket UI), `/tdd`, atau `/execute` kapan pun Anda siap."*
- **Fleksibilitas Gaya Interaksi:**
  - `--level pemula`: Penjelasan ekstra ramah, analogi kampus yang dekat dengan keseharian mahasiswa, dan penuntunan kode langkah demi langkah.
  - `--level jago`: Diskusi singkat dan padat ala *peer review* tingkat lanjut (fokus pada Big O, *concurrency lock*, dan *memory overhead*).
