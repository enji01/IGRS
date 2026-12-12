---
name: project-epic-persistence
description: >-
  Protokol Manajemen Keterbatasan Konteks AI (Epic Persistence & Context Hydration).
  Gunakan skill ini jika fitur berskala besar/epik memiliki lebih dari 1 fase kerja.
forge_version: "3.6.0"
forged_at: "2026-12-12"
updated_at: "2026-12-12"
project_name: "Integrated Game Rating System (IGRS)"
---
# PROTOKOL MANAJEMEN KETERBATASAN KONTEKS AI (THE EPIC PERSISTENCE)
# DOMAIN: Integrated Game Rating System (IGRS)

> 🚨 **HUKUM PRESERVASI INGATAN MULTI-SESI**
> Karena model AI memiliki keterbatasan jendela konteks (*Context Window Limit*) dan mengalami pemadatan konteks (*Context Compaction*) seiring panjangnya riwayat percakapan, setiap inisiatif fitur berskala epik (memuat lebih dari 1 fase/tiket) WAJIB mematuhi protokol preservasi fisik ini.

---

## 1. Penciptaan Prasasti Epik (`docs/epics/<nama-epic>.md`)
Saat ideasi di `/feature-spec` menghasilkan dekomposisi fitur yang memuat lebih dari 1 fase pengerjaan (Epik Multi-Fase):
1. AI **WAJIB** memastikan direktori `docs/epics/` tersedia di repositori.
2. AI **WAJIB** membuat satu berkas fisik Markdown bernama `docs/epics/<nama-epic-kebab-case>.md` **sekaligus** memecah baris story terkait di `ROADMAP.md` menjadi **sub-bullet anak** (agar `/review` tidak pernah salah mencentang `[x]` baris induk sebelum seluruh fase tuntas).
3. Dokumen Prasasti Epik wajib memiliki struktur standar berikut:
   ```markdown
   ---
   epic_name: "[Nama Epik]"
   created_at: "YYYY-MM-DD"
   status: "IN_PROGRESS"
   milestone: "Epik [X]: [Nama Epik di ROADMAP.md]"
   ---

   # EPIK: [Judul Epik Lengkap]

   ## 1. Latar Belakang & Nilai Bisnis
   [Uraian masalah nyata yang diselesaikan dan aktor yang terdampak]

   ## 2. Konsensus Arsitektur & Invariant Inti
   [Pola arsitektur, pemisahan layer, kontrak data, dan batas toleransi kegagalan]

   ## 3. Master Checklist Pelaksanaan
   - [ ] **Fase 1:** [Nama Sub-Fitur / Tiket 1] (Target Modul: `path/...`) — Status: [In Progress (Issue #X) / Selesai (Issue #X)]
   - [ ] **Fase 2:** [Nama Sub-Fitur / Tiket 2] (Target Modul: `path/...`) — Status: [Backlog]
   - [ ] **Fase 3:** [Nama Sub-Fitur / Tiket 3] (Target Modul: `path/...`) — Status: [Backlog]

   ## 4. Log Perjalanan, Utang Teknis, & Keputusan Penting
   - [Tanggal]: [Keputusan arsitektural, catatan handoff/utang teknis antar-fase seperti cutover env/SMTP, atau perubahan scope yang disepakati]
   ```

---

## 2. Protokol Restorasi Ingatan Otomatis (Autonomous Context Hydration)
Protokol ini aktif secara otomatis pada **2 pemicu**:
1. **Pemicu Otomatis Fase 0 `/feature-spec`:** Setiap kali sesi `/feature-spec` dibuka, AI wajib memindai direktori `docs/epics/` untuk mencari berkas dengan `status: "IN_PROGRESS"` (meski user tidak menyebut nama epiknya).
2. **Pemicu Kelanjutan Sesi Eksplisit:** Ketika pengguna memulai sesi baru dan berkata:
   - *"Lanjutkan tiket kemarin"* / *"Sekarang kita kerjakan Fase 2"* / *"Lanjut epik [nama epik]"*

AI **DILARANG KERAS**:
- Meminta pengguna menceritakan ulang apa yang sudah dibahas di sesi sebelumnya.
- Berasumsi, menebak-nebak, atau mengarang struktur fase dari ingatan samar.

AI **WAJIB MUTLAK**:
1. Mengidentifikasi berkas epik terkait di direktori `docs/epics/`.
2. Secara fisik memanggil tool eksplorasi (`view_file` atau `read_file`) pada berkas `docs/epics/<nama-epic>.md` tersebut sebelum menyusun balasan.
3. Mengonfirmasi status fase kerja terakhir kepada pengguna berdasarkan data fisik berkas epik:
   > *"Berdasarkan prasasti epik di `docs/epics/<nama-epic>.md`, Fase 1 telah tuntas (Issue #X) dan sekarang kita siap melanjutkan ke **Fase 2: [Nama Fase]**. Mari kita mulai!"*

---

## 3. Protokol Sinkronisasi Penutupan Fase (Closed-Loop `/review`)
Setiap kali sebuah tiket yang menjadi bagian dari `docs/epics/<nama-epic>.md` dinyatakan **`🟢 PASS`** pada `/review`:
1. Perbarui baris fase terkait di `## 3. Master Checklist Pelaksanaan` menjadi `- [x] **Fase N:** ... — Status: Selesai (Issue #[Nomor])`.
2. Tambahkan 1 baris ringkasan *handoff* & celah terbuka untuk fase berikutnya pada `## 4. Log Perjalanan, Utang Teknis, & Keputusan Penting`.
3. Ubah YAML frontmatter `status: "IN_PROGRESS"` menjadi `status: "COMPLETED"` **HANYA apabila 100% seluruh fase di checklist sudah `[x]`** (selaras dengan penguncian `[x]` baris induk di `ROADMAP.md`).
