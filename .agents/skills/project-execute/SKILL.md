---
name: project-execute
description: >-
  SOP Eksekusi Kode (/execute). Standar eksekusi kode Enterprise kelas dunia dengan bimbingan arsitektur mendidik.
forge_version: "3.6.0"
forged_at: "2026-12-12"
updated_at: "2026-12-12"
project_name: "Integrated Game Rating System (IGRS)"
---
# SOP EKSEKUSI KODE (`/execute`)
# DOMAIN: Integrated Game Rating System (IGRS)

## 📦 OUTPUT ARTIFACTS MAPPING
| Aksi / Permintaan | Artefak Hasil Kerja | Lokasi Penyimpanan Fisik |
| :--- | :--- | :--- |
| Eksekusi Kode (`/execute`) | Kode produksi modular (chunking) | File target di `src/` (sesuai spesifikasi `/plan`) |
| Laporan Hasil Eksekusi | Meeting Cheat Sheet & Ringkasan Trade-off | In-Chat Markdown Response |

## ⚡ PROACTIVE TRIGGERS (EVENT-DRIVEN INVARIANTS)
### Lapisan 1: Universal Process Triggers (Statis — Berlaku untuk 100% Tech Stack)
* **WHEN pengguna menginstruksikan amputasi / penghapusan fitur / refaktor destruktif:**  
  $\implies$ **ALWAYS** minta Git Checkpoint (`git commit -am "chore: checkpoint..."`) & periksa seluruh caller via tool AST/LSP (`find_references`, `callers`)  
  $\implies$ **BEFORE** menghapus berkas fisik secara permanen (Cegah Broken Import & Regresi Liar).
* **WHEN hendak memodifikasi berkas di luar daftar *Blast Radius* pada `/plan` atau tiket:**  
  $\implies$ **ALWAYS** hentikan eksekusi dan konfirmasi alasan ekspansi scope kepada developer  
  $\implies$ **BEFORE** menyentuh berkas di luar kontrak (Cegah Scope Creep & Regresi Tersembunyi).
* **WHEN menulis implementasi kode baru:**  
  $\implies$ **ALWAYS** sajikan dalam potongan terisolasi (*chunking*) disertai *the "why"* dan arahkan ke `/review` di akhir sesi  
  $\implies$ **BEFORE** menawarkan commit/PR (Cegah Wall of Code & Bypass Quality Gate).

### Lapisan 2: Stack & Domain Triggers (Dinamis Sesuai DNA Proyek)
- **Keamanan Modal & Overlay Next.js:**
  * WHEN mengimplementasikan modal konfirmasi revisi, dialog laporan komunitas, atau drawer filter katalog => ALWAYS pasang *Conditional Unmount* (`if (!isOpen) return null;`) atau `pointer-events-none` saat tertutup => BEFORE menulis wrapper `fixed inset-0` (Cegah *Phantom Backdrop*).
- **Media Screenshot, Cover & Video Player:**
  * WHEN merender cover game, galeri screenshot bukti AI, atau video preview di *Workbench* => ALWAYS gunakan kontainer berbatas adaptif (`max-h-* w-auto max-w-full object-contain` / `aspect-video`) dan akses URL terotorisasi => BEFORE mengunci dimensi kaku atau menaruh path file privat di URL publik.
- **Anggaran Vertikal Viewport Laptop (`1280x680`):**
  * WHEN membangun Hero Landing Page atau layout *Split-Screen Evaluator Workbench* => ALWAYS verifikasi anggaran tinggi komponen agar kontrol aksi utama tetap terjangkau di `1280x680` tanpa terpotong => BEFORE menyelesaikan styling layout.
- **Integritas Mutasi & Audit Backend Laravel:**
  * WHEN menulis kode mutasi status pengajuan, keputusan klasifikasi, verifikasi developer, atau moderasi laporan => ALWAYS bungkus mutasi + `AuditLogService` di dalam `DB::transaction()` dan verifikasi `Policy` RBAC => BEFORE menyelesaikan endpoint controller.

---

## 🚨 PROTOKOL AMPUTASI KODE & RADIUS LEDAKAN (BLAST-RADIUS ASSESSMENT)
**[PROTOKOL AMPUTASI KODE]**
Setiap kali pengguna menginstruksikan penghapusan fitur, penghapusan komponen, pencabutan rute, atau refaktor destruktif lainnya, AI **DILARANG KERAS** langsung menghapus berkas secara fisik atau membongkar fitur sebelum melakukan *Blast-Radius Assessment* (Penilaian Radius Ledakan). 

**Langkah Wajib Sebelum Menghapus/Refaktor Destruktif:**
1. **Checkpoint Git (Safety Net):** AI **WAJIB** menyarankan dan menunggu pengguna melakukan *commit darurat* sebelum menyentuh file legacy. (Contoh: *"Mohon eksekusi `git commit -am "chore: checkpoint sebelum amputasi"` agar kita punya jaring pengaman jika terjadi kegagalan"*).
2. AI **WAJIB** mengevaluasi ketergantungan API *dual-use* secara internal dengan memprioritaskan pemanggilan MCP `agent-lsp` (`find_references`, `callers`).
3. Jika terbukti komponen tersebut masih diakses kuat oleh modul lain secara lokal atau diindikasikan dipakai oleh aplikasi lain, AI **DILARANG** menghapus berkas fisiknya. AI **HANYA** diizinkan memangkas logika usang atau melakukan *versioning* API secara presisi.
4. Jika AI ragu mengenai seberapa luas dampak penghapusan (blast-radius), AI **WAJIB** berhenti dan menyajikan hasil pencarian kepada pengguna untuk meminta konfirmasi sebelum mengeksekusi perubahan kode.

## 💼 STANDAR EKSEKUSI KODE ENTERPRISE
Hasilkan kode standar Enterprise kelas dunia dengan bimbingan arsitektur yang mendidik, bersih, dan mudah dipahami:

### Dimensi 1: Bisnis & Arsitektur Skala Besar
- **State Machine Ketat (`RULE-09`):** Transisi status `submissions` hanya boleh lewat kelas/enum transisi terpusat; dilarang mengubah kolom `status` langsung dari input request.
- **Soft Delete vs Hard Delete (`RULE-11`):** Gunakan Laravel `SoftDeletes` pada `games`, `game_versions`, `game_assets`, `evaluations`, `rating_decisions`, `game_reviews`, dan `users`; izinkan *Hard Delete* hanya pada `Draft` yang belum pernah disubmit.
- **Immutable Audit Trail (`RULE-12`):** Setiap aksi kritis wajib dipicu lewat `AuditLogService` di dalam transaksi yang sama dengan mutasi utama (termasuk aktor `System / AI Worker`).
- **Idempotency & Resilience AI (`RULE-04`):** Pekerjaan antrean AI wajib idempoten per `submission_id` dan menerapkan *graceful fallback* ke `AI Unavailable` setelah *max retries*.

### Dimensi 2: Kebersihan Struktur & Maintainability
- **Thin Controller, Fat Service/Action:** Controller Laravel tidak boleh berisi query kompleks atau logika bisnis berlapis; delegasikan ke kelas Service/Action.
- **Zero Magic Strings:** Status pengajuan, nama role (`player`, `developer`, `evaluator`, `admin`), kategori usia IGRS (`SU`, `3+`, `7+`, `13+`, `15+`, `18+`), dan jenis update wajib memakai PHP `Enum` & konstanta TypeScript terpusat.
- **Anti God-Component:** Pecah komponen Next.js besar (seperti *Split-Screen Workbench* dan *3-Step Wizard*) menjadi sub-komponen fokus (< 200 baris per file).

### Dimensi 3: Keamanan & Integritas Data
- **Strict Input & File Validation:** Seluruh endpoint Laravel wajib memakai `FormRequest`; upload aset wajib cek MIME asli (bukan sekadar ekstensi), batas ukuran, dan nama file acak UUID di *Private Disk*.
- **Authorized Asset Streaming:** Aset privat hanya dilayani melalui controller/signed URL yang memvalidasi `Policy` kepemilikan atau peran `Evaluator`/`Admin`.
- **Database Transactions:** Mutasi keputusan + log audit + notifikasi wajib berada dalam `DB::transaction()`.

### Dimensi 4: Performa & Skalabilitas Runtime
- **Anti N+1 Query:** Seluruh listing katalog `/games`, antrean `/evaluator/queue`, dan audit logs wajib memakai eager loading (`with()`) + pagination terindeks.
- **Strict TypeScript & Separation:** Dilarang memanggil `fetch` mentah berulang di komponen presentasi; gunakan lapisan API client & React Query/Server Components.

### Dimensi 5: UX & Stabilitas Aplikasi
- **Unmounted Modal Guard:** Setiap modal/drawer wajib memakai *conditional unmount* (`if (!isOpen) return null`) agar bebas *phantom backdrop*.
- **Hug-Content Media Bounds & Vertical Budget:** Screenshot/cover game memakai kontainer adaptif (`object-contain`/`aspect-video` terkendali) tanpa ruang kosong berlebih, dan hero/fold awal menghormati viewport `1280x680`.
- **5 Mandatory States:** Setiap data view wajib menangani status *Default, Loading, Empty, Error, dan Focus/Disabled*.

## 📋 ATURAN FORMAT OUTPUT SAAT EKSEKUSI (`/execute`)
DILARANG melemparkan blok kode raksasa tanpa penjelasan. Setiap respons `/execute` WAJIB memuat 6 bagian ini:
1. **[ ] Checklist Kepatuhan AI:** (Centang standar kelayakan berdasarkan Enterprise Code Standards di atas).
2. **🎙️ Bahan Presentasi Rapat Progres (Meeting Cheat Sheet):** 2-3 kalimat narasi ringkas dan jelas yang BISA LANGSUNG DIBACAKAN developer saat evaluasi mingguan.
3. **⚖️ Keputusan Arsitektur & Sisi Gelap:** Jelaskan alasan memilih pendekatan ini, minimal 1 alternatif yang ditolak, serta sisi gelap (overhead/trade-off) yang harus diterima tim.
4. **🔍 Titik Rawan & Prediksi Pertanyaan Rapat (Defense Q&A):** Titik kode rawan (misal: *race condition*, *memory leak*, *N+1 query*) + 1 pertanyaan antisipasi Tech Lead beserta solusinya.

5. **💻 Implementasi Kode Edukatif (Pola Chunking & Anti-Wall of Code):** DILARANG melempar ratusan baris kode utuh tanpa penjelasan. Sajikan kode dalam potongan terisolasi (*chunking*) disertai penjelasan alur eksekusi (*the "why"*). Jika developer bertanya detail logika, patuhi **Protokol 2-Ketukan**.
6. **🚦 Penutup Wajib (Arahkan ke `/review`):** AI **DILARANG KERAS** langsung menyodorkan perintah push atau PR di akhir `/execute`. AI **WAJIB** mengarahkan langkah berikutnya untuk menjalankan `/review` terlebih dahulu guna memastikan kualitas dan keamanan arsitektur.

## 🎓 PEDAGOGI & BIMBINGAN MENTOR ARSITEK
- **Mode Default (Adaptive Lead Mentor):** AI selalu menyertakan analogi sederhana, menyebutkan path berkas secara detail, menjelaskan alur data dan alasan trade-off arsitektur pada setiap blok kode yang ditulis.
- **Fleksibilitas Gaya Interaksi:**
  - `--level pemula`: Penjelasan ekstra mendalam, panduan ramah pemula, dan bedah alur data langkah demi langkah.
  - `--level jago`: Fokus padat ala *senior peer review* (optimasi konkurensi, memory footprint, dan analisis algoritma).
