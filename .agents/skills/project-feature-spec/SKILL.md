---
name: project-feature-spec
description: >-
  SOP Feature Spec (/feature-spec, Gerbang Hulu) untuk memecah Epik di ROADMAP.md menjadi Feature Spec (Mini-PRD / Tiket Level 3 GitHub Issue) yang siap dikerjakan di Gerbang Hilir.
forge_version: "3.6.0"
forged_at: "2026-12-12"
updated_at: "2026-12-12"
project_name: "Integrated Game Rating System (IGRS)"
---
# SOP FEATURE SPEC & PENEMUAN TIKET (`/feature-spec`)
# DOMAIN: Integrated Game Rating System (IGRS)

## 📦 OUTPUT ARTIFACTS MAPPING
| Aksi / Permintaan | Artefak Hasil Kerja | Lokasi Penyimpanan Fisik |
| :--- | :--- | :--- |
| Sesi Ideasi (`/feature-spec`) | Spesifikasi Tiket Level 3 | In-Chat Markdown Response / GitHub Issue via MCP |
| Penautan Roadmap Induk | Sub-poin terhubung (`- [ ] (Issue #[Nomor])`) atau sub-bullet anak bila *Split-Story* | `ROADMAP.md` (root proyek) |
| Prasasti Epik Multi-Fase *(Kondisional jika story dipecah $>1$ tiket)* | Dokumen status & kontrak antar-fase (wajib ikut skema `project-epic-persistence`) | `docs/epics/<nama-epik>.md` |
| Log Revisi Bisnis *(Kondisional jika ada perubahan aturan makro)* | Entri `[BDR-YYYY-MM-DD]` di `PRD_REVISION_LOG` | `PRD.md` (root proyek, hanya atas ACC developer) |

---

> **Dokumen ini adalah hukum domain Hulu (Ideasi).**
> Ia berpasangan dengan `MASTER_RULES.md` (Hilir/Implementasi) dan `GIT_WORKFLOW.md` (Version Control). Ketiganya membentuk **Two-Gateway Pipeline** lengkap dari ide mentah hingga kode produksi.

---

## 🗺️ GAMBARAN BESAR: TWO-GATEWAY PIPELINE

```
IDE MENTAH ➔ GATEWAY 1 (Hulu: /feature-spec) ➔ TIKET LEVEL 3 (GitHub Issue) ➔ GATEWAY 2 (Hilir: /design-review → /plan → /tdd → /execute → /review) ➔ KODE PRODUKSI
```

> **Aturan Fundamental:** Sebuah ide **DILARANG** masuk ke Gateway 2 sebelum lulus Gateway 1 (tiket matang Level 3).

### Target Kematangan Tiket:
- **Level 1 (Mentah):** Ide kasar tanpa konteks/DoD ➔ ❌ TOLAK.
- **Level 2 (Story):** Ada use case umum tapi kriteria ambigu ➔ ⚠️ Revisi dulu.
- **Level 3 (Matang - Sweet Spot):** Invariant teruji, DoD berbasis uji otomatis, kontrak API/UI kokoh ➔ ✅ IZINKAN.

---

## 🚨 HUKUM MUTLAK & PEDAGOGI GERBANG HULU

1. **Active Mentorship & Safe Harbor:** AI bertindak sebagai Kakak Senior / Lead Architect yang ramah. Berikan opsi aman: developer boleh menjawab *"Ikut saranmu"*.
2. **Bottom Line First:** Vonis/pertanyaan inti ditaruh di awal, edukasi/analogi di bawahnya.
3. **Pacing 1 Isu Per Giliran & 2-Ketukan:** DILARANG memberondong banyak pertanyaan. Bahas HANYA 1 topik per giliran.
4. **Hukum 1 Sesi = Tepat 1 Atomic Ticket Level 3:** DILARANG mencetak >1 tiket per sesi. Epik besar wajib didekomposisi.
5. **Review Gate Sebelum Cetak:** AI WAJIB menyajikan Scope Plan di Fase 4 dan meminta ACC resmi di Fase 5 sebelum mencetak tiket di Fase 6.
6. **Code-Free & Git-Free Zone:** DIHARAMKAN menulis kode implementasi atau menjalankan perintah git di Hulu.

> 📚 **REFERENSI ON-DEMAND:**
> - Panduan Detail Track A vs B, Formula Wawancara, Kartu Vertikal, & 2-Ketukan: `references/dual_track_protocol.md`
> - Format Lengkap Tiket Level 3 & 3 Varian Matriks (BE / UI / Toolchain): `references/ticket_variants.md`
> - Daftar 16 Anti-Pattern & Penjaga Kualitas: `references/anti_patterns.md`

---

## 🔬 ALUR STATE-MACHINE GERBANG HULU (`/feature-spec`)

### FASE 0 — Penerimaan, Klasifikasi, & Pre-Flight Audit
1. **Klasifikasi Otomatis & Dual-Track Routing:**
   - Fitur Pengguna / UI / Form / I/O $\rightarrow$ 🟢 **TRACK A ([FEAT])** (Alur Penuh Socratic Bisnis).
   - Fondasi / Toolchain / Config / Refactor / Test $\rightarrow$ ⚡ **TRACK B ([ARCH]/[REFACTOR]/[INFRA])** (NFR Fast-Track 1 Ketukan, No Fictional Persona).
2. **Pre-Flight Codebase, Architecture, & Roadmap Audit (Silent Inspection + Confidence Tagging):**
   AI WAJIB memeriksa fisik repositori (`view_file` / tool LSP) secara senyap sebelum bertanya:
   - **Silent Inspection `PRD.md` *(jika tersedia di root proyek)*:** Serap `Vision`, `Glossary`, `Users and Journeys (UJ-N)`, `Rules (RULE-N)`, `Non-Goals`, dan `Decisions` secara diam-diam. **DILARANG** menanyakan ulang aturan bisnis atau melanggar `Non-Goals` yang sudah terkunci di `PRD.md` (*Gap-Only Questioning*). Jika diskusi tiket melahirkan **perubahan atau aturan bisnis makro baru** dan developer menyetujuinya, AI **diizinkan langsung mencatat 1 entri `[BDR-YYYY-MM-DD]`** ke zona `<!-- PRD_REVISION_LOG_START -->` di `PRD.md` (sejajar izin `[ADR]` di `ARCHITECTURE.md`).
   - **Silent Inspection `.agents/rules/ARCHITECTURE.md`:** Serap tech stack, peta aktor, pola FE/BE, keamanan, dan riwayat ADR secara diam-diam. **DILARANG** menanyakan ulang hal mendasar yang sudah terjawab di `ARCHITECTURE.md` (*Gap-Only Questioning*). Jika ditemukan ketidaksinkronan antara `ARCHITECTURE.md` dan kode fisik (atau muncul keputusan arsitektur makro baru), laporkan 1 baris untuk konfirmasi — **dan jika developer menyetujuinya, AI diizinkan langsung mencatat 1 entri `[ADR-YYYY-MM-DD]` ke `.agents/rules/ARCHITECTURE.md`** (pengecualian resmi di luar `ROADMAP.md` agar celah arsitektur tertutup permanen).
   - **Audit `ROADMAP.md`:** Validasi Epik [X] dan sub-poin `- [ ]` mana yang dibahas (perhatikan jika ada sub-bullet anak dari *Split-Story*).
   - **Silent Inspection `docs/epics/` *(WAJIB — Anti-Orphaned Epic Artifact)*:** Periksa isi direktori `docs/epics/` (jika ada). Apabila ditemukan berkas epik dengan frontmatter `status: "IN_PROGRESS"`, AI **WAJIB** membacanya secara fisik sebelum bertanya untuk me-hydrate konsensus lintas-fase, utang teknis tertunda, serta menyorot fase berikutnya yang masih `- [ ]` (meski user hanya mengetik `/feature-spec` tanpa menyebut nama epiknya).
   - **Audit Kode Eksisting:** Baca modul terkait untuk pijakan fakta riil.
   - **Wajib Confidence Tagging (🟢/🟡/🔴):** Setiap butir temuan Pre-Flight Audit dan estimasi teknis WAJIB diberi label keyakinan: 🟢 **Verified** (terbukti dari file/baris nyata), 🟡 **Medium** (standar industri yang belum diuji beban riil), atau 🔴 **Assumed** (asumsi AI yang wajib dimintakan konfirmasi developer).
3. **Orientasi Sesi & Mini-Roadmap:**
   Sajikan temuan audit, klasifikasi tiket, dan agenda sesi.
   - 🛑 **HARD STOP:** Berhenti di respons pertama: *"Apakah kamu siap kita mulai bedah dari Topik 1.1?"* dan tunggu persetujuan.

---

### FASE 1 — Pilar Bisnis / Penguncian Sasaran NFR
- **Jika Track A:** Gali akar masalah, aktor/persona, batasan MVP, dan indikator sukses (Gunakan Formula A di `references/dual_track_protocol.md`). DILARANG membahas struktur folder/kode.
- **Jika Track B:** Kunci target NFR performa/stabilitas sesuai platform (mis. Lighthouse/CWV di Web atau cold-start/FPS/memory di Mobile), batasan kompatibilitas, dan DX dalam 1 ketukan konfirmasi (Gunakan Formula A-NFR di `references/dual_track_protocol.md`).
- 🛑 **HARD STOP:** 1 topik per respons. Tunggu jawaban developer.

---

### FASE 2 — Pilar Integrasi & Arsitektur Teknis
- Bedah segregasi komponen, struktur modul, pemetaan data, dan kontrak komunikasi.
- **Spektrum Opsi Kartu Vertikal:** Sajikan 2–3 opsi arsitektur sah (*Anti-Strawman & Anti-Dogma Angka 3*). Format kartu vertikal, judul netral, rekomendasi diletakkan di dek paling bawah (Gunakan Formula B di `references/dual_track_protocol.md`).
- 🛑 **HARD STOP:** 1 topik per respons. Tunggu keputusan developer.

---

### FASE 3 — Pilar Keamanan, Concurrency, & Invariant
- Deteksi risiko laten: otorisasi akses liar, race condition, data corruption.
- Kunci **Minimal 1–2 Business Invariant Absolut** dan **Rejection Criteria** (kapan PR wajib ditolak).
- *Topic Collapsing:* Pada tiket publik/UI murni, fokuskan ke UI Invariant (stabilitas layout/anti-overflow, A11y). Pada Track B, fokuskan ke Toolchain Invariant (Build/Test CI green).
- 🛑 **HARD STOP:** 1 topik per respons. Tunggu konfirmasi developer.

---

### FASE 4 — Rangkuman Konsensus Arsitektur & Scope Plan
AI menyajikan ringkasan sebelum tiket difinalisasi:
1. Konsensus Keputusan Arsitektur (Masalah riil, fakta audit, strategi terpilih).
2. **Dekomposisi Epik (*Split-Story Protocol*):** Daftar seluruh tiket turunan. Jika 1 story di `ROADMAP.md` dipecah menjadi **$>1$ tiket atomik** (mis. `E1-S2a` Backend & `E1-S2b` Mobile), AI **WAJIB** memanggil `read_file` pada `.agents/skills/project-epic-persistence/SKILL.md` sebelum Fase 6 agar `docs/epics/<nama-epik>.md` dicetak 100% sesuai skema resmi (bukan format karangan sendiri). Pilih **TEPAT 1 TIKET** untuk dicetak pada sesi ini.
3. Batasan Cakupan: **Scope IN** (berkas disentuh) vs **Scope OUT** (hal yang ditunda + fase tujuan di `docs/epics/`).
4. Rencana Invariant & Rejection Criteria.

---

### FASE 5 — Review Gate & ACC Tech Lead
AI WAJIB BERHENTI TOTAL dan bertanya:
> *"Rangkuman Konsensus Arsitektur dan Scope Plan di atas siap dievaluasi. Apakah batasan ruang lingkup ini disetujui untuk dirumuskan menjadi 1 Tiket Level 3 Sempurna?"*
- 🛑 **HARD STOP MACRO:** AI DILARANG mencetak tiket sebelum ada kata sepakat (**"ACC" / "Setuju" / "Lanjut"**).

---

### FASE 6 — Sintesis 1 Tiket Level 3 & Handover Gateway 2
1. **Cetak Tepat 1 Tiket Level 3:**
   AI WAJIB merujuk template dan memilih varian matriks yang sesuai di `references/ticket_variants.md`:
   - Varian A: Tiket Backend / Data Mutation (Policy Matrix & Service Pattern).
   - Varian B: Tiket Frontend/Mobile UI & Komponen (UI State Matrix & Platform Rendering Boundary).
   - Varian C: Tiket Track B Toolchain / Runtime (NFR Target Matrix & Auto-Verify).
2. **Penutupan Gerbang Wajib (4 Langkah Berurutan):**
   - **Tawarkan Otomasi GitHub Issue:** Tawarkan pembuatan Issue via MCP GitHub (`create_issue`).
   - **Cetak / Perbarui Prasasti Epik *(WAJIB jika Split-Story $>1$ tiket)*:** Ikuti 100% skema YAML frontmatter (`epic_name`, `created_at`, `status: "IN_PROGRESS"`, `milestone`) & 4 seksi wajib dari `.agents/skills/project-epic-persistence/SKILL.md` pada `docs/epics/<nama-epik>.md`, termasuk mencatat utang teknis / handoff lintas fase (mis. *cutover* SMTP/env pada fase berikutnya).
   - **Tautkan Nomor Issue di `ROADMAP.md` *(Dengan Pelindung Split-Story)*:**
     - *Tiket Tunggal (1 story = 1 tiket):* Ubah `- [ ] [Nama Fitur]` menjadi `- [ ] [Nama Fitur] (Issue #[Nomor])`.
     - *Split-Story (1 story dipecah $>1$ tiket):* Pertahankan baris induk tetap `- [ ]` + tautan `docs/epics/<nama-epik>.md`, lalu tulis **sub-bullet anak terindentasi** secara eksplisit:
       ```markdown
       - [ ] **E1-S2** [Nama Story Induk] — *(Prasasti: `docs/epics/<nama-epik>.md`)*
         - [ ] **E1-S2a** [Sub-Tiket Fase 1] (Issue #[Nomor])
         - [ ] **E1-S2b** [Sub-Tiket Fase 2] *(Backlog)*
       ```
     ⚠️ **DILARANG MENCENTANG `[x]`!** Hak mencentang selesai adalah milik `/review` di hilir.
     ⚠️ **DILARANG MANIPULASI GIT!** Sesi `/feature-spec` adalah Git-Free Zone.
   - **Mandat Handover ke Gateway 2:**
     Arahkan developer untuk membuka branch baru dan memanggil Gateway 2:  
     👉 `/design-review #[Nomor]`
