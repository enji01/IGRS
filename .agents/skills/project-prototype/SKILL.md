---
name: project-prototype
description: >-
  SOP Prototyping Visual Interaktif (/prototype). Eksperimen tata letak di kanvas Penpot berbasis CSS Flexbox/Grid dengan perlindungan Konstitusi DESIGN.md, Anti-AI Slop, dan The Visual Contract Gate sebelum koding dimulai.
forge_version: "3.6.0"
forged_at: "2026-12-12"
updated_at: "2026-12-12"
project_name: "Integrated Game Rating System (IGRS)"
---
# SOP PROTOTYPING VISUAL & VISUAL CONTRACT GATE (`/prototype`)
# DOMAIN: Integrated Game Rating System (IGRS)

## 📦 OUTPUT ARTIFACTS MAPPING
| Aksi / Permintaan | Artefak Hasil Kerja | Lokasi Penyimpanan Fisik |
| :--- | :--- | :--- |
| Prototyping Fitur UI (`/prototype`) | Frame Interaktif Kanvas Penpot (Auto-Layout + *Play Flows* & *Click Wiring*) + Bukti Ekspor Visual | Kanvas Aktif Penpot *(atau Wireframe Terstruktur pada Mode Fallback)* |
| Pengesahan Kontrak Visual & Jejak Permanen | Laporan *Visual Contract Gate* (`PASS`/`BLOCKED`) + **Prototype Manifest** (`docs/specs/issue-XX-...md`) | `docs/specs/issue-XX-...md` & In-Chat Markdown |

## ⚡ PROACTIVE TRIGGERS (EVENT-DRIVEN INVARIANTS)
### Lapisan 1: Universal Process Triggers (Statis — Khusus Tiket Ber-Antarmuka UI)
* **WHEN pengguna memanggil `/prototype`:**  
  $\implies$ **ALWAYS** baca `.agents/rules/DESIGN.md` dan seksi `## 🎨 Kontrak Antarmuka` di berkas rencana `docs/specs/issue-XX-...md` secara senyap (*Silent Inspection*)  
  $\implies$ **BEFORE** menyusun copy atau menggambar satu kotak pun di kanvas Penpot (Kunci Konsistensi Sistem & Ruang Lingkup Fitur).
* **WHEN merancang tampilan fitur di `/prototype`:**  
  $\implies$ **ALWAYS** jaga ruang lingkup **100% Per-Fitur (Ticket-Level)** — **DILARANG** merombak ulang `DESIGN.md` seluruh aplikasi tanpa izin DDR eksplisit  
  $\implies$ **BEFORE** merender komponen ke kanvas (Cegah *Scope Mismatch* & *Frankenstein UI*).
* **WHEN mahasiswa selesai memodifikasi prototipe di Penpot dan ingin lanjut ke `/execute`:**  
  $\implies$ **ALWAYS** jalankan **The Visual Contract Gate** (rekonsiliasi layar & konstanta backend + audit integritas alur klik) lalu tulis **Prototype Manifest** di `docs/specs/issue-XX-...md`  
  $\implies$ **BEFORE** mengizinkan transisi ke `/tdd` atau `/execute` (Cegah Field Liar, Salah Konstanta, & *Dead-End Flow*).

> 📚 **REFERENSI ON-DEMAND WAJIB:**
> - **Standar Anti-AI Visual/Text Slop, Wikipedia Humanizer, & Web Guidelines:** `references/anti_slop_design_guide.md` *(WAJIB dibaca pada Fase 2 sebelum membuat teks & tata letak).*

---

> 🎨 **FILOSOFI KURIKULUM DESAIN ANTARMUKA INTERAKTIF:**
> Gerbang `/prototype` adalah ruang bermain kreatif (*Vibe Coding & Design*) di mana mahasiswa bebas mencoba tata letak CSS Flexbox/Grid nyata dan berdiskusi visual di kanvas **Penpot** tanpa langsung pusing melihat ratusan baris kode JSX/HTML — namun tetap dijaga ketat oleh **The Visual Contract Gate** agar kreativitas visual tidak pernah mematahkan kontrak database & API di `/plan`.

---

## 🔬 ALUR 4 FASE PROTOTYPING & REKONSILIASI KONTRAK (`/prototype`)

Awali setiap respons di **Baris 1 (Bottom Line First)** dengan status fase aktif.

### FASE 1: SILENT INSPECTION `DESIGN.md` & EKSTRAKSI KONTRAK `/plan`
1. **Cek Tiket Pure Backend:** Jika tiket saat ini murni Backend/CLI tanpa antarmuka visual, informasikan dengan ramah bahwa `/prototype` otomatis di-bypass dan arahkan langsung ke `/tdd` atau `/execute`.
2. **Kunci Kontrak Fitur, Kamus Bisnis, & Sistem:**
   - Serap aturan warna, font, radius, dan larangan dari `.agents/rules/DESIGN.md` (🟢 Verified). *(Jika `.agents/rules/DESIGN.md` masih berupa kerangka mentah v0 karena Epik 0 terlewat, ingatkan ramah 1 baris untuk mengkalibrasinya terlebih dahulu).*
   - Rujuk `Glossary` & `Users and Journeys (UJ-N)` di **`PRD.md`** *(jika tersedia di root proyek)* agar nama layanan, label status, dan istilah peran pada copy UI 100% seragam dengan kamus bisnis proyek.
   - Ekstrak daftar **Field Data Sah**, **Tombol Aksi + Endpoint**, dan **5 State Wajib** (*Default, Loading, Empty, Error, Focus*) dari `docs/specs/issue-XX-...md`.
   - **Ekstrak Konstanta Backend & Kontrak (`🟢 Verified`):** Jika copy layar akan menyebut angka kebijakan nyata (mis. *OTP TTL*, *cooldown* kirim ulang, limit *rate-limit*, batas ukuran/jumlah upload, *auto-cancel* timer), verifikasi angkanya langsung dari kode sumber backend atau `docs/api/openapi.json` — **DILARANG menebak angka** dari ingatan.

---

### FASE 2: RACIKAN COPY MANUSIAWI & KOMPOSISI ANTI-SLOP
Sebelum menyentuh kanvas, baca `references/anti_slop_design_guide.md` dan sajikan draf ringkas untuk disepakati mahasiswa:
1. **Copywriting UI Asli (0 `Lorem Ipsum`, 0 Klise AI, 0 *Copy Leak*):**
   - Teks judul, label input, tombol CTA spesifik, dan pesan *Empty/Error state* yang membumi sesuai bisnis proyek serta cocok dengan konstanta backend (`🟢 Verified`).
   - **Copy Leak Check:** DILARANG menaruh catatan teknis/implementasi di teks yang tampil pada layar pengguna (mis. `"(angka tabular)"`, `"(44x44)"`, `"gunakan Cubit"`).
   - **Pola Baku Keamanan Auth (*Anti-Enumeration* OWASP):** Untuk alur lupa sandi/OTP, gunakan pesan netral seragam (*"Jika email terdaftar, kode OTP telah dikirim..."*) agar penyerang tidak bisa memanen daftar email terdaftar.
2. **Struktur Layout, Viewport Target, & Pemisahan State (`Satu Frame = Satu State`):**
   - **Hukum `Satu Frame = Satu State`:** DILARANG mencampur 2 state bertentangan di 1 frame (mis. form sebelum kirim dicampur banner konfirmasi sesudah kirim). Pisahkan menjadi 2 frame terpisah yang dihubungkan interaksi klik!
   - *Bila Web / Responsive Fullstack:* Rencana susunan Desktop (`1280 × 680` / `1440 × 900`) & Mobile (`375 × 812`) yang mematuhi *Named Rules* di `DESIGN.md`.
   - *Bila Mobile-Only (Flutter / RN / Android / iOS):* Fokus pada frame Mobile acuan `DESIGN.md` (mis. `402 × 874` / `390 × 844`) + antisipasi layar kecil (`360px`) & lanskap — **tidak perlu** memaksakan frame Desktop 1280px.

> 🛑 **HARD STOP FASE 2:** Tanyakan singkat: *"Apakah teks copy dan susunan bagian layar di atas sudah pas untuk langsung kita tuangkan ke kanvas Penpot?"*

---

### FASE 3: EKSPERIMEN INTERAKTIF DI KANVAS PENPOT (Remote Hosted `design.penpot.app` / Self-Hosted MCP)

#### 🟢 Jalur Utama — Jika Penpot MCP Aktif & Terhubung:
1. **Preflight Koneksi Ringan (`return 1`):** Sebelum mengirim skrip berat, jalankan probe minimal via `mcp__penpot__execute_code` (`return 1;`) untuk memastikan jembatan WebSocket aktif.
   - Jika terkena *Gateway Timeout*, hentikan sementara dan tampilkan panduan baku: *"Tab Penpot tidak boleh di-minimize terlalu lama karena fitur Memory Saver browser menidurkan WebSocket; masukkan `design.penpot.app` ke daftar Always keep these sites active, lalu klik Connect/Reconnect pada plugin Penpot MCP."*
   - Setiap skrip wajib memanggil `penpot.openPage(targetPage)` bila berpindah/membuat halaman agar konteks kanvas sinkron.
2. **`mcp__penpot__penpot_api_info`:** Cek dokumentasi API Penpot live terlebih dahulu bila ragu properti Auto-Layout atau `Action`/`Interaction` agar bebas error skrip.
3. **`mcp__penpot__execute_code` (Visual + *Interaction Wiring Gate*):**
   - Bangun frame sesuai target platform di `DESIGN.md` (Desktop & Mobile untuk Web; frame Mobile acuan untuk Mobile-Only) menggunakan **Auto-Layout Penpot**, terapkan token warna/tipografi dari `DESIGN.md`, dan sertakan variasi state penting (*Empty/Error/Loading*).
   - **Interaction Wiring Gate (Mode Play ▶ Wajib Aktif):**
     - Buat minimal 1 *Play Flow* bernama via `page.createFlow(name, startBoard)` (pisahkan Flow jika ada peran berbeda, mis. Flow Customer vs Flow Admin).
     - Sambungkan seluruh tombol CTA, tautan navigasi, tombol kembali (`←`), serta transisi otomatis seperti Splash (`shape.addInteraction('after-delay', { type: 'navigate-to', destination }, delayMs)`).
     - Untuk item menu/daftar yang bisa diklik, pasang interaksi pada **kontainer baris selebar penuh** (mis. `width >= 250, height >= 44`), bukan hanya pada node teks label di dalamnya.
     - Skrip wiring wajib **idempoten** (bersihkan interaksi/flow lama pada page target sebelum memasang ulang) dan melaporkan metrik cakupan (`wired` vs `missing`).
     - **Penandaan `[PROTOTYPE-ONLY]`:** Setiap kontrol uji khusus demonstrasi prototipe (mis. tombol toggle *preview* role Staff ↔ Owner di Flow Admin) **WAJIB** diberi label eksplisit `[PROTOTYPE-ONLY]` agar tidak bocor masuk menjadi fitur kontrak di `/tdd` atau `/execute`!
4. **`mcp__penpot__import_image`:** Masukkan logo/aset nyata proyek bila tersedia.
5. **`mcp__penpot__export_shape` (Multimodal Self-Review Wajib):** Ekspor frame yang baru dibuat menjadi PNG, periksa sendiri apakah ada teks bertabrakan, kontras buruk, *copy leak*, atau elemen keluar batas, perbaiki jika ada cacat, lalu serahkan kanvas beserta panduan Play ▶ kepada mahasiswa:
   > *"Prototipe interaktif sudah terpasang di kanvas Penpot-mu (`X` kabel klik & `Y` Play Flow aktif)! Silakan klik ikon **Play (▶)** dan utak-atik tampilan sesukamu. Kalau sudah puas, kabari aku **"Cek prototipe final"** biar kita validasi bareng sebelum mulai koding!"*

#### 🟡 Jalur Fallback Ramah — Jika Penpot MCP Belum Terpasang / Offline:
- **DILARANG** memblokir alur belajar mahasiswa!
- Sajikan cetak biru tata letak visual terstruktur (diagram blok Flexbox/Grid + tabel token `DESIGN.md` + copy lengkap) sehingga mahasiswa dapat menyusunnya secara mandiri di aplikasi web Penpot (`design.penpot.app`) lalu mengirimkan tangkapan layar hasilnya ke chat (atau menyetujui cetak biru tersebut untuk lanjut ke Fase 4).
- Sertakan catatan pengingat ramah cara mengaktifkan Penpot MCP sesuai `ONBOARDING.md` bila ingin mode otomatis di sesi berikutnya.

---

### FASE 4: 🛡️ THE VISUAL CONTRACT GATE & PROTOTYPE MANIFEST (SATPAM SEBELUM `/execute`)
Saat mahasiswa menyatakan desain prototipe selesai (setelah mereka bereksperimen/mengubah-ubah kanvas), AI **WAJIB** menginspeksi kanvas akhir (`execute_code` / `export_shape` atau screenshot mahasiswa) terhadap **4 pilar** sebelum mengizinkan `/tdd` atau `/execute`:
1. **Keselarasan Kontrak `/plan` & `DESIGN.md`:** Seluruh field, tombol aksi, 5 state wajib, palet token, & *Visual Scope Lock* (item bertag `[PROTOTYPE-ONLY]` dicatat eksplisit sebagai non-kontrak).
2. **Rekonsiliasi Konstanta Backend (`🟢 Verified`):** Cocokkan seluruh angka kebijakan di copy UI (TTL OTP, *cooldown*, batas upload, *rate-limit*) langsung dengan kode backend / `docs/api/openapi.json` serta pastikan 0 *Copy Leak* teknis & 0 *State Mixing* (`Satu Frame = Satu State`).
3. **Audit Integritas Alur Interaktif (Khusus Jalur Penpot MCP):** Verifikasi 0 CTA/tombol tanpa interaksi, 0 *dead-end* tak terhubung, dan seluruh layar dapat dijangkau dari titik mulai *Play Flow* (`missing == 0`).

- **KASUS A — 100% SELARAS (`✅ VISUAL CONTRACT: PASS`):**
  Seluruh 3 pilar di atas terpenuhi.
  - **Wajib Tulis Prototype Manifest (Anti-Orphaned Prototype):** Catat ringkas ke bagian `## 🎨 Kontrak Antarmuka` pada `docs/specs/issue-XX-...md`: URL/nama file Penpot, nama *Page*, daftar *Board/Frame*, daftar *Play Flow*, cakupan wiring (`X wired, 0 missing`), daftar pengecualian `[PROTOTYPE-ONLY]`, dan status `✅ VISUAL CONTRACT: PASS` (agar `/tdd`, `/execute`, dan sesi berikutnya punya pijakan fisik).
  $\implies$ Nyatakan **LOLOS** dan arahkan ke gerbang koding: **`/tdd`** atau **`/execute`**!

- **KASUS B — DITEMUKAN DEVIASI KONTRAK / ALUR PUTUS / KONSTANTA MELESET (`🛑 VISUAL CONTRACT: BLOCKED`):**
  Misalnya mahasiswa menambahkan kolom input baru di Penpot yang belum ada di skema database/API, menambah tombol fitur baru, atau menghapus field wajib di `/plan`.
  $\implies$ **HARD STOP! AI DILARANG KERAS MENGIZINKAN `/execute`!** Sajikan temuan deviasi dengan ramah tanpa menyalahkan, lalu berikan **2 Opsi Rekonsiliasi Netral**:
  1. **Opsi 1 — Sesuaikan Kanvas Penpot ke Kontrak `/plan`:** Hapus/simpan dulu elemen tambahan tersebut untuk tiket berikutnya agar pengerjaan tiket saat ini tetap fokus dan sesuai jadwal.
  2. **Opsi 2 — Perbarui Kontrak Hulu (`/plan` & API/DB):** Jika elemen baru hasil eksperimen visualmu memang krusial untuk fitur ini, kita kembali sebentar ke `/plan` untuk memperbarui skema database & `docs/api/openapi.json` secara resmi sebelum mulai menulis kode di `/execute`.

---

## 🎓 PEDAGOGI MENTOR DESAIN ANTARMUKA
* **Dorong Eksperimen Tanpa Takut Salah:** Puji keberanian mahasiswa bereksperimen di kanvas visual, sambil tanamkan pelajaran rekayasa perangkat lunak terpenting: *setiap kotak input baru di layar membawa konsekuensi nyata pada validasi API dan kolom database di belakang layar (*End-to-End Traceability*).*
