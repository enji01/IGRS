---
title: "Integrated Game Rating System (IGRS)"
template: prd
version: 1.1.0
status: approved
created: "2026-12-12"
updated: "2026-12-12"
---

# Product Requirements Document — Integrated Game Rating System (IGRS)

## Table of Contents
- [Document Purpose](#document-purpose)
- [Vision](#vision)
- [Users and Journeys](#users-and-journeys)
- [Glossary](#glossary)
- [Rules](#rules)
- [Features and Requirements](#features-and-requirements)
- [AI Behavior and Evaluation](#ai-behavior-and-evaluation)
- [Non-Goals & MVP Scope](#non-goals--mvp-scope)
- [Decisions](#decisions)
- [Open Questions](#open-questions)
- [Business Decision & Revision Log (BDR)](#business-decision--revision-log-bdr)

---

## Document Purpose
Dokumen ini menjadi *Single Source of Truth* untuk kebutuhan bisnis, aktor, aturan domain (`RULE-N`), dan batasan MVP **Integrated Game Rating System (IGRS)** pada profil proyek **`production`** (portofolio individu berstandar siap rilis).

- **Peta Eksekusi & Urutan Epik:** Lihat [ROADMAP.md](./ROADMAP.md)
- **Arsitektur Teknis & Stack:** Lihat [.agents/rules/ARCHITECTURE.md](./.agents/rules/ARCHITECTURE.md)
- **Panduan Desain Visual (*Civic Tech / Regulatory Slate*):** Lihat [.agents/rules/DESIGN.md](./.agents/rules/DESIGN.md)

---

## Vision
**Integrated Game Rating System (IGRS)** adalah platform web terpusat yang mengorkestrasi proses pengajuan game, pengelolaan aset privat lintas versi, pra-analisis konten berbasis *Artificial Intelligence* (AI), evaluasi manual oleh Evaluator berwenang, hingga publikasi klasifikasi usia resmi beserta ruang partisipasi komunitas.

Sistem ini menyelesaikan masalah proses evaluasi game yang terpisah-pisah dan sulit dilacak—di mana dokumen, screenshot, dan video tersebar tanpa riwayat versi atau bukti audit yang konsisten. IGRS memisahkan secara tegas empat jenis penilaian (*AI Pre-Rating*, *Official Age Classification*, *Community Rating*, dan *Community Content Feedback*) agar publik mendapat informasi kelayakan usia yang objektif sekaligus pengalaman bermain dari komunitas, dengan transparansi bahwa platform ini adalah **simulasi sistem pendukung berbasis standar klasifikasi usia IGRS Indonesia**.

---

## Users and Journeys

### Daftar Aktor & Peran RBAC
| Aktor | Tipe | Wewenang Utama |
| :--- | :--- | :--- |
| **Guest** | Publik (Tanpa Login) | Melihat landing page, katalog game (`Classified` + `Released`), detail game publik, ulasan komunitas, dan panduan klasifikasi IGRS. |
| **Player** | Pengguna Terverifikasi | Seluruh akses `Guest` + memberi *Community Rating* 5-aspek, menulis ulasan, mengirim *Content Feedback* & *Report Game/Review*, serta memantau aktivitasnya sendiri (mengakomodasi fungsi *Community* dalam satu role). |
| **Developer** | Studio Terverifikasi Admin | Seluruh akses `Player` (kecuali pada game sendiri) + mengelola profil studio, membuat *Draft* & *Submit* pengajuan game/versi, mengunggah aset privat, melihat *AI Pre-Rating* game sendiri, dan menindaklanjuti revisi. |
| **Evaluator** | Penilai Berwenang | Memeriksa antrean pengajuan, meninjau aset privat (gambar/video), bukti *AI Pre-Rating*, dan *Content Feedback* komunitas pada *Split-Screen Workbench*, meminta revisi, serta menetapkan *Official Age Classification*. |
| **Administrator** | Pengelola Platform | Verifikasi profil Developer baru, manajemen akun & *multi-role*, konfigurasi kategori/indikator IGRS, moderasi laporan ulasan/spam, dan peninjauan *Audit Logs*. |
| **System / AI Worker** | Aktor Mesin Internal | Menjalankan antrean analisis AI (*Teks + Screenshot*) secara asinkron, melakukan *auto-retry*, memindahkan status ke `Waiting for Review` (atau `AI Unavailable` saat gagal), dan mencatat log otomatis. |

### Alur Bisnis End-to-End

```mermaid
flowchart LR
    Dev["Developer Ajukan Game dan Aset"] --> Val["Backend Validasi & Simpan"]
    Val --> AI["AI Worker: Pre-Rating Teks & Screenshot"]
    AI -->|"Selesai / Fallback AI Unavailable"| Eval["Evaluator Workbench"]
    Eval -->|"Perlu Perbaikan"| Rev["Revision Required -> Developer"]
    Rev --> Val
    Eval -->|"Approved / Classified"| Pub["Katalog Publik (Jika Released)"]
    Pub --> Com["Player: Rating, Review & Content Feedback"]
```

### User Journeys (`UJ-N`)
- **UJ-1. Verifikasi & Pengajuan Game oleh Developer:** Raka, seorang developer indie yang baru mendaftar akun `Player`, mengajukan profil studio di `/developer/register` dan menunggu persetujuan `Administrator`. Setelah berstatus `Verified`, ia membuka *3-Step Submission Wizard* di `/developer/submissions/[id]/edit`, mengisi metadata `v1.0` (`Unreleased`), mengunggah screenshot dan video gameplay ke penyimpanan privat, mengisi deklarasi konten, lalu menekan *Submit*. Pengajuan masuk ke antrean `AI Worker`, dan Raka dapat memantau status serta hasil *AI Pre-Rating* miliknya di `/developer/submissions/[id]`. *(realizes: FR-02, FR-04, FR-05, FR-06, FR-07, FR-10)*
- **UJ-2. Evaluasi Manual & Penetapan Klasifikasi oleh Evaluator:** Nadia (`Evaluator`) membuka `/evaluator/queue`, memilih pengajuan yang sudah berstatus `Waiting for Review` (atau `AI Unavailable`), lalu masuk ke *Split-Screen Review Workbench* (`/evaluator/reviews/[id]`). Di panel kiri ia memeriksa deklarasi Raka, memutar video unggahan secara manual, dan melihat screenshot mana yang ditandai AI; di panel kanan ia mengisi *Manual Assessment* berbasis indikator IGRS dan memilih *Approve / Classified (13+)* atau *Request Revision* dengan alasan wajib. Keputusan tercatat di `decision_history` dan memicu notifikasi ke Raka. *(realizes: FR-08, FR-09, FR-10, FR-12)*
- **UJ-3. Pembaruan Versi Game (`Minor Patch` vs `Content Update`):** Setelah `v1.0` ditandai `Released` dan tayang di publik, Raka merilis pembaruan `v1.1` (perbaikan bug) atau `v2.0` (penambahan mode cerita baru). Selama `v2.0` masih dalam proses evaluasi, halaman publik tetap menampilkan data dan klasifikasi resmi `v1.0` tanpa gangguan hingga `v2.0` resmi disetujui. *(realizes: FR-11)*
- **UJ-4. Eksplorasi Katalog, Rating, & Content Feedback oleh Player:** Dimas (`Player`) mencari game bertema aksi untuk usia `13+` di `/games`, membuka `/games/[slug]`, melihat badge klasifikasi resmi IGRS terpisah dari skor *Community Rating* 5-aspek, lalu menulis ulasan dan memberi skor pengalaman bermain. Saat menemukan adegan bahasa kasar yang belum tercantum di deklarasi, Dimas mengirim *Content Feedback* melalui `/games/[slug]/feedback` untuk ditinjau Evaluator. *(realizes: FR-14, FR-15, FR-16, FR-17)*
- **UJ-5. Tata Kelola, Moderasi & Audit oleh Administrator:** Sari (`Administrator`) membuka `/admin` untuk menyetujui pendaftaran studio baru (`/admin/developers`), menindaklanjuti laporan ulasan spam di `/admin/reports`, dan memeriksa jejak mutasi keputusan atau perubahan role di `/admin/audit-logs`. *(realizes: FR-03, FR-04, FR-13, FR-17, FR-18)*

---

## Glossary
- **IGRS Indonesia Simulation:** Acuan kategori usia resmi mengacu pada Permenkominfo No. 2 Tahun 2024 (**SU / Semua Umur, 3+, 7+, 13+, 15+, 18+**) beserta indikator kontennya, disertai penafian eksplisit bahwa sistem ini adalah prototipe simulasi portofolio.
- **AI Pre-Rating:** Rekomendasi klasifikasi awal otomatis dari `AI Worker` berdasarkan analisis teks & screenshot, lengkap dengan *confidence score*, bukti gambar pemicu, dan catatan ketidakpastian. **Bukan klasifikasi resmi.**
- **Official Age Classification:** Keputusan klasifikasi usia resmi yang ditetapkan oleh `Evaluator` berwenang dan tersimpan bersama alasan serta riwayat keputusan.
- **Community Rating:** Penilaian kualitas pengalaman bermain dari `Player` (5 aspek: Gameplay, Story, Visual, Audio, Overall) ditambah ulasan tertulis. **Tidak memengaruhi klasifikasi usia.**
- **Community Content Feedback:** Laporan terstruktur dari `Player` mengenai dugaan ketidaksesuaian konten game untuk ditinjau ulang oleh `Evaluator` (tidak mengubah rating secara otomatis).
- **AI Unavailable:** Status pengajuan yang tetap diteruskan ke antrean `Evaluator` dengan peringatan khusus apabila layanan AI gagal memproses setelah *auto-retry*.
- **Minor Patch vs Content Update:** Pembagian tipe pembaruan versi game; *Minor Patch* melewati verifikasi ringan Evaluator untuk mewarisi klasifikasi versi sebelumnya, sedangkan *Content Update* wajib melalui siklus penuh *AI Pre-Rating* + evaluasi manual.
- **Unreleased vs Released:** Status rilis game; game `Unreleased` (termasuk seluruh aset privatnya) disembunyikan penuh dari katalog publik hingga ditandai `Released` setelah terklasifikasi.

---

## Rules
- **RULE-01 (Pemisahan 4 Jenis Rating):** Sistem WAJIB memisahkan *AI Pre-Rating*, *Official Age Classification*, *Community Rating*, dan *Community Content Feedback*; skor komunitas tidak boleh memengaruhi kategori usia, dan hasil AI tidak boleh ditampilkan ke publik sebagai rating resmi.
- **RULE-02 (Standar Klasifikasi Acuan):** Kategori usia resmi dikunci pada 6 tingkat IGRS Indonesia (`SU`, `3+`, `7+`, `13+`, `15+`, `18+`) dengan penafian transparan *"Simulasi Sistem Pendukung Berbasis Standar IGRS"*.
- **RULE-03 (Visibilitas `Unreleased` & Transisi Versi):** Game berstatus `Unreleased` tidak tampil di katalog publik. Saat versi baru (`v2.0`) sedang dalam status `Submitted`/`Under Evaluation`/`Revision Required`, katalog publik WAJIB tetap menampilkan versi terakhir yang sudah `Classified` (`v1.0`).
- **RULE-04 (Ruang Lingkup AI & Fallback `AI Unavailable`):** Pada MVP, *AI Worker* hanya memproses teks (metadata, deskripsi, deklarasi) dan screenshot secara asinkron (*background queue*). Jika AI gagal setelah *auto-retry*, pengajuan tetap masuk ke antrean Evaluator dengan penanda **`AI Unavailable`**.
- **RULE-05 (Multi-Role RBAC & Backend Enforcement):** Satu akun boleh memiliki lebih dari satu role (`users` <-> `user_roles`), dan setiap permintaan API WAJIB diverifikasi di backend (izin role, kepemilikan resource, dan status workflow yang sah).
- **RULE-06 (Conflict-of-Interest Guard & Anti-Abuse):** `Developer` dilarang memberi *Community Rating*, ulasan, atau *Content Feedback* pada game miliknya sendiri; `Evaluator` dilarang memberi rating publik pada game yang pernah/sedang ia evaluasi; setiap `Player` maksimal mengirim 1 rating dan 1 ulasan per game (dapat diedit).
- **RULE-07 (Gerbang Verifikasi Developer):** Akun baru wajib memverifikasi email dan profil `Developer` wajib disetujui `Administrator` (`Verified`) sebelum diperbolehkan menekan *Submit* pengajuan game (boleh menyimpan `Draft` sebelumnya).
- **RULE-08 (Aturan Update Versi):** Pengajuan versi baru wajib memilih `Minor Patch` (verifikasi ringan Evaluator untuk pewarisan klasifikasi dengan jejak audit) atau `Content Update` (siklus penuh AI + Evaluator).
- **RULE-09 (State Machine Status Pengajuan):** Transisi status (`Draft ➔ Submitted ➔ Validation ➔ AI Analysis ➔ Waiting for Review / AI Unavailable ➔ Under Evaluation ➔ Revision Required / Approved / Rejected`) WAJIB divalidasi di backend dan tidak dapat dilompati melalui manipulasi klien.
- **RULE-10 (Proteksi Aset Privat):** Aset unggahan pengajuan (`Private`) hanya dapat diakses oleh Developer pemilik dan Evaluator/Admin yang berwenang melalui endpoint/signed URL terotorisasi, bukan URL publik statis.
- **RULE-11 (Soft Delete Audit vs Hard Delete Draft):** Entitas bernilai audit (game yang pernah disubmit, versi, aset bukti, evaluasi, keputusan, ulasan terlapor, dan akun) WAJIB menggunakan *Soft Delete* (`deleted_at`); *Hard Delete* hanya diizinkan pada *Draft* yang belum pernah disubmit.
- **RULE-12 (Immutable Audit Trail):** Aktivitas kritis (login, verifikasi developer, mutasi aset privat, perubahan deklarasi, permintaan revisi, penetapan/ubah keputusan, moderasi, dan perubahan role) WAJIB dicatat ke `audit_logs` secara *append-only* bersama identitas aktor manusia atau `System / AI Worker`.

---

## Features and Requirements

### F1 — Fondasi Data, Autentikasi & Verifikasi Developer
- **FR-01:** Sistem menyediakan skema database relasional inti, master 6 kategori usia IGRS Indonesia + indikator konten, serta seeder akun demo per peran. *(Realizes: UJ-1, UJ-2, UJ-5)*
- **FR-02:** `Guest` dapat mendaftar akun `Player`, memverifikasi email, login/logout menggunakan token aman, mereset password, dan memperbarui profil pribadinya. *(Realizes: UJ-1, UJ-4)*
- **FR-03:** `Administrator` dapat mengelola pengguna serta menetapkan atau mencabut multi-role (`Player`, `Developer`, `Evaluator`, `Administrator`) dengan validasi RBAC terpusat di backend. *(Realizes: UJ-5)*
- **FR-04:** `Player` dapat mengajukan profil studio di `/developer/register`, dan `Administrator` dapat menyetujui atau menolak verifikasi developer di `/admin/developers` sebelum izin submit game aktif. *(Realizes: UJ-1, UJ-5)*

### F2 — Pengajuan Game, Aset Privat & Manajemen Versi
- **FR-05:** `Developer` terverifikasi dapat membuat *Draft*, mengisi metadata game & *changelog*, mengisi deklarasi konten, menghapus permanen *Draft* yang belum pernah disubmit, dan menekan *Submit* pada *3-Step Submission Wizard*. *(Realizes: UJ-1)*
- **FR-06:** `Developer` dapat mengunggah aset (cover, screenshot, video gameplay/cutscene, dokumen pendukung) dengan validasi ekstensi/MIME/ukuran ke *Private Storage* yang hanya bisa diakses pihak berwenang. *(Realizes: UJ-1)*
- **FR-10:** `Developer` dapat memantau progres pengajuan serta hasil *AI Pre-Rating* game miliknya dan mengirimkan perbaikan saat status menjadi `Revision Required`. *(Realizes: UJ-1, UJ-2)*
- **FR-11:** `Developer` dapat mengajukan versi baru (`v1.1`, `v2.0`) dengan tipe `Minor Patch` atau `Content Update` serta mengubah status publikasi game terklasifikasi antara `Unreleased` dan `Released`. *(Realizes: UJ-3)*

### F3 — AI Pre-Rating Asinkron & Evaluasi Manual
- **FR-07:** `System / AI Worker` secara asinkron menganalisis teks (metadata, deskripsi, deklarasi) dan screenshot untuk menghasilkan rekomendasi pra-rating, indikator konten, bukti gambar pemicu, *confidence score*, catatan ketidakpastian, dan versi model—serta melakukan *auto-retry* atau meneruskan dengan status `AI Unavailable` bila gagal. *(Realizes: UJ-1, UJ-2)*
- **FR-08:** `Evaluator` dapat menelusuri antrean pengajuan (`/evaluator/queue`) dan memeriksa seluruh data game, deklarasi, galeri aset privat, pemutar video manual, bukti AI, dan *Content Feedback* dalam satu *Unified Split-Screen Review Workbench*. *(Realizes: UJ-2)*
- **FR-09:** `Evaluator` dapat mengisi *Manual Assessment* berbasis indikator IGRS dan menetapkan keputusan (`Approved / Classified`, `Revision Required`, `Rejected`) lengkap dengan alasan yang tercatat di `decision_history`. *(Realizes: UJ-2)*

### F4 — Tata Kelola, Notifikasi & Audit
- **FR-12:** `Developer`, `Evaluator`, `Player`, dan `Administrator` menerima notifikasi *in-app* atas perubahan status penting (AI selesai, minta revisi, keputusan terbit, laporan masuk). *(Realizes: UJ-2, UJ-5)*
- **FR-13:** `Administrator` dapat mengelola konfigurasi kategori/indikator IGRS (`/admin/settings`) dan menelusuri catatan *Immutable Audit Logs* (`/admin/audit-logs`) dengan filter aktor dan jenis aksi. *(Realizes: UJ-5)*
- **FR-18:** Sistem menerapkan *Soft Delete* pada entitas bernilai audit serta proteksi keamanan web dasar (*SQLi/XSS/CSRF/Brute-Force/Broken Access Control*). *(Realizes: UJ-5)*

### F5 — Etalase Publik & Ekosistem Komunitas
- **FR-14:** `Guest` dan `Player` dapat menjelajahi Landing Page (`/`), Katalog Game dengan pencarian dan multi-filter IGRS (`/games`), halaman Panduan Klasifikasi IGRS (`/rating-guide`), serta FAQ (`/about`). *(Realizes: UJ-4)*
- **FR-15:** `Guest` dan `Player` dapat melihat halaman Detail Game (`/games/[slug]`) yang memisahkan secara jelas *Official Age Classification* beserta indikator kontennya dari rata-rata & distribusi *Community Rating*. *(Realizes: UJ-4)*
- **FR-16:** `Player` yang memenuhi aturan anti-*self-rating* dapat memberikan 1 *Community Rating* (5 aspek) dan 1 ulasan tertulis per game yang telah `Released` serta memperbaruinya. *(Realizes: UJ-4)*
- **FR-17:** `Player` dapat mengirim *Community Content Feedback* dan *Report Game/Review* (`/games/[slug]/feedback`), memantau riwayat aktivitasnya di `/dashboard`, sementara `Evaluator` meninjau *Content Feedback* dan `Administrator` memoderasi laporan pelanggaran di `/admin/reports`. *(Realizes: UJ-4, UJ-5)*

### Inventaris Layar Terkunci (~23 Rute Terpadu)
- **Public & Etalase:** `/` (Landing), `/games` (Katalog + Search & Filter), `/games/[slug]` (Detail Game + Rating & Ulasan), `/rating-guide` (Info IGRS & Disclaimer), `/about` (FAQ & Bantuan).
- **Auth & Player Hub:** `/login`, `/register` (+ verifikasi email & `/forgot-password`), `/dashboard` (Player Hub, Aktivitas & Notifikasi), `/profile` (Profil Akun & Pengajuan Developer), `/games/[slug]/feedback` (Content Feedback & Report).
- **Developer Studio:** `/developer/register`, `/developer` (Dashboard), `/developer/games` (My Games & Versions), `/developer/submissions/[id]/edit` (3-Step Submission Wizard), `/developer/submissions/[id]` (Tracker, AI Pre-Rating & Revisi).
- **Evaluator Workspace:** `/evaluator` (Dashboard), `/evaluator/queue` (Antrean), `/evaluator/reviews/[id]` (Unified Split-Screen Review Workbench).
- **Admin Panel:** `/admin` (Dashboard), `/admin/developers` (Verifikasi Studio), `/admin/users` (User & Multi-Role), `/admin/reports` (Moderasi Komunitas), `/admin/settings` (Konfigurasi IGRS), `/admin/audit-logs` (Audit Log).

---

## AI Behavior and Evaluation
- **Batasan Kewenangan AI:** AI hanya menghasilkan *AI Pre-Rating* internal; sistem **dilarang** menjadikan output AI sebagai keputusan klasifikasi resmi publik tanpa persetujuan `Evaluator`.
- **Transparansi Bukti & Ketidakpastian:** Setiap hasil AI wajib menyertakan daftar indikator terdeteksi, referensi aset/screenshot pemicu, *confidence score*, catatan ketidakpastian, dan `ai_model_version`.
- **Mode Kegagalan & Fallback:** Jika layanan eksternal gagal, *rate-limited*, atau *timeout* setelah *auto-retry* terbatas, `AI Worker` wajib mencatat kegagalan ke `ai_job_logs` dan meneruskan pengajuan ke antrean Evaluator dengan label **`AI Unavailable`** agar alur klasifikasi tidak lumpuh.

---

## Non-Goals & MVP Scope
- **In-Scope (MVP Rilis Pertama):** Seluruh fitur `FR-01` s.d. `FR-18` pada arsitektur `Next.js + Laravel REST API + MySQL 8.0 + Python FastAPI AI Service` untuk teks + screenshot dan pemutaran video manual oleh Evaluator.
- **Explicitly Deferred (*Out-of-Scope* MVP):**
  1. **Analisis AI Video Gameplay (*Frame Sampling*) & Audio (*Speech-to-Text*):** Ditunda ke rilis lanjutan karena kebutuhan komputasi worker berat dan pengujian akurasi dataset skala besar; pada MVP video diunggah dan ditinjau manual oleh Evaluator.
  2. **Pemindai Malware Engine (ClamAV) & Ekspor Sertifikat PDF Resmi:** Ditunda; pada MVP keamanan upload ditangani via validasi ekstensi/MIME/batas ukuran dan *Private Storage* terotorisasi.
  3. **Multi-Regulasi Internasional (PEGI / ESRB) & Integrasi Lembaga Eksternal:** Ditunda; MVP fokus pada simulasi standar IGRS Indonesia.
  4. **Email SMTP Produksi:** Untuk pengujian portofolio lokal/terbatas, email verifikasi/notifikasi dapat berjalan di mode dev/log/Mailtrap dan mengandalkan *In-App Notification* sebagai jalur utama.

---

## Decisions
- **Rigour Tier `production` untuk Portofolio:** Dipilih standar kualitas `production` (RBAC backend ketat, *audit trail*, *soft delete*, *OpenAPI contract*, *state machine*) sambil menjaga ruang lingkup fitur tetap realistis bagi developer solo.
- **Standar IGRS Indonesia (`1A`):** Mengacu ke kelompok usia `SU, 3+, 7+, 13+, 15+, 18+` dengan disclaimer simulasi, mengalahkan kategori fiktif acak.
- **Konsolidasi Aktor (`1A`):** Meleburkan peran *Community Reviewer* ke dalam `Player` terverifikasi dan moderasi laporan ke `Administrator`, serta menambah aktor eksplisit `System / AI Worker`.
- **Konsolidasi UI 35 Halaman Awal ke ~23 Rute Terpadu (`1A + 2A`):** Menggabungkan *Search/Filter* ke `/games`, *Rate/Review* ke `/games/[slug]`, *3-Step Submission Wizard* untuk Developer, dan *Unified Split-Screen Review Workbench* untuk Evaluator tanpa mengurangi satu pun kebutuhan fungsional.
- **Tech Stack Terpisah (`1A`):** `Next.js (React)` + `Laravel REST API` + `MySQL 8.0` + `Python FastAPI AI Service`, memanfaatkan pengalaman PHP/SQL sekaligus memamerkan arsitektur *decoupled API* & integrasi AI asinkron.

---

## Open Questions
- **OQ-01:** `[RESOLVED via BDR-004: Python FastAPI AI Service memakai multi-provider adapter terkontrol AI_PROVIDER (default 'heuristic' deterministik untuk demo/CI offline tanpa biaya API, serta adapter HTTP opsional 'gemini' dan 'openai' Vision+Text ketika AI_API_KEY diisi), dengan auto-retry 3x dan fallback otomatis ke AI Unavailable.]` — *Owner: Developer, dikunci saat `/feature-spec E2-S1`.*
- **OQ-02:** `[RESOLVED via BDR-003: Menggunakan Laravel Local Private Disk ('private' -> storage/app/private) sebagai default demo/lokal tanpa mewajibkan Docker, dengan konfigurasi env PRIVATE_FILESYSTEM_DRIVER yang siap dialihkan ke MinIO/S3.]` — *Owner: Developer, dikunci saat `/feature-spec E1-S4`.*

---

## Business Decision & Revision Log (BDR)
<!-- PRD_REVISION_LOG_START -->
- **[2026-12-12] [BDR-001 — Baseline PRD]:** Pengesahan spesifikasi produk awal hasil `/forge-constitution` Tahap 1–2.
- **[2026-12-12] [BDR-002 — Kalibrasi Database ke MySQL 8.0]:** Menyesuaikan target database dari PostgreSQL 16 ke MySQL 8.0.30 + Redis bawaan Laragon sesuai kesiapan lingkungan lokal `E0-01`.
- **[2026-12-14] [BDR-003 — Penyimpanan Aset Privat Lokal Configurable (`OQ-02`)]:** Mengunci disk `'private'` berbasis `local` (`storage/app/private`) sebagai default MVP agar demo lokal Laragon berjalan ringan, tetap env-configurable ke `s3`/MinIO, serta menyepakati pengisian *Draft* boleh dilakukan sejak profil studio terdaftar sementara *Submit* tetap terkunci hingga `Verified` (`RULE-07`) dengan syarat minimal 1 Cover + 1 Screenshot + deklarasi konten terkonfirmasi.
- **[2026-12-14] [BDR-004 — Multi-Provider Adapter AI Pre-Rating (`OQ-01`)]:** Mengunci Python FastAPI AI Service menggunakan pola multi-provider adapter (`heuristic` deterministik sebagai default aman demo/offline + adapter HTTP `gemini` & `openai` opsional via `AI_PROVIDER`), komunikasi internal server-to-server terautentikasi (`X-Internal-Service-Token`) dengan transfer screenshot privat langsung dari Laravel Worker (`RULE-10`), serta *auto-retry* maks 3 kali sebelum *fallback* `AI Unavailable` (`RULE-04`).
<!-- PRD_REVISION_LOG_END -->
