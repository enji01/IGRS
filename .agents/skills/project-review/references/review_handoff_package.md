# PANDUAN REFERENSI: PAKET PENYERAHAN TIKET & HANDOFF PR (`/review`)
**Direktori Rujukan On-Demand untuk Bagian 3 Laporan Audit — 100% Lossless Extraction**

---

## 📬 Bagian 3: Action Hook & Paket Penyerahan Tiket (Handoff Package)

DILARANG menutup respons audit dengan salam santai atau kalimat umum seperti "silakan buat PR dan kabari tech lead". AI WAJIB menyajikan seluruh komponen Handoff Package berikut secara utuh:

* *Sinkronisasi Dokumen Roadmap & Prasasti Epik (Roadmap Alignment Gate + Anti-Premature Parent Check):*
  - AI **WAJIB** secara otomatis memperbarui `ROADMAP.md` di root proyek dengan mencentang item checklist (`- [x]`) yang berhasil diselesaikan oleh tiket ini.
  - **Hukum Anti-Premature Parent Check (Khusus *Split-Story*):** Jika tiket ini adalah sub-bagian dari story yang dipecah (mis. `E1-S2a` dari induk `E1-S2`), AI **HANYA BOLEH** mencentang `- [x]` pada sub-bullet tiket ini (`E1-S2a`). AI **DILARANG KERAS** mencentang `- [x]` pada baris induk (`E1-S2`) sebelum **100% seluruh sub-bullet anaknya** berstatus `[x]`!
  - **Sinkronisasi Prasasti Epik (`docs/epics/*.md` — WAJIB bila tiket terkait epik multi-fase):** Periksa direktori `docs/epics/`; jika tiket ini tercatat di berkas epik aktif, perbarui baris fasenya menjadi `- [x] **Fase N:** ... — Status: Selesai (Issue #[Nomor])`, tambahkan 1 baris ringkasan *handoff*/catatan fase berikutnya di `Log Perjalanan`, dan ubah frontmatter `status: "COMPLETED"` **hanya jika 100% seluruh fase di checklist sudah `[x]`**.
* *Ringkasan Handoff Sesi Padat (Anti-Context Drift Antar-Tiket):* Sebelum draf PR, cantumkan tepat 3 butir padat (~5–8 baris, tanpa menyalin isi kode) agar sesi atau anggota tim berikutnya dapat melanjutkan tanpa membaca ulang obrolan panjang:
  1. **Keputusan Terkunci (*Decisions Made*):** 1–3 keputusan arsitektur/trade-off kunci yang disahkan pada tiket ini.
  2. **Artefak Fisik (*Artifact Paths*):** Daftar jalur file utama yang dibuat/diubah + path `docs/specs/issue-XX-...md`.
  3. **Celah Terbuka (*Open Gaps / Next Ticket Notes*):** Utang teknis sadar (*accepted risk*) atau dependensi yang perlu diketahui tiket berikutnya (tulis *"Tidak ada"* bila bersih).
* *Langkah Git & Push:* Perintah terminal siap salin yang mencakup keseluruhan alur Git (`git add .`, `git commit -m "..."` sesuai standar Conventional Commits, lalu `git push -u origin <branch>`).
* *Draf Pull Request Siap Salin:* Judul PR & Deskripsi PR lengkap (mengintegrasikan ringkasan fitur, trade-off, dan checklist DoD). AI **WAJIB** mengekstrak nomor issue dari nama branch aktif (`issue-<nomor>`) atau artefak plan dan mencantumkan `Closes #<nomor-issue>` di baris paling atas deskripsi PR untuk menjamin penutupan otomatis tiket di GitHub dan menggerakkan kartu Kanban dari `In Progress` ke `Done` saat PR di-merge. Sertakan juga penetapan label PR resmi: `needs-review` dan label domain/modul terkait. Draf PR ini WAJIB disajikan sepenuhnya di dalam blok kode markdown (` ```markdown `) agar mudah disalin utuh oleh pengguna.
* *Pelayanan Proaktif & Penawaran MCP GitHub PR:* DILARANG melakukan `git merge` lokal ke `main`. Di akhir sesi, AI **WAJIB** mengambil alih beban kognitif pengguna dengan menawarkan secara elegan:
  > *"Audit telah lulus dengan predikat Enterprise. Apakah Anda ingin saya langsung membuatkan Pull Request resminya menggunakan MCP GitHub (`create_pull_request`) ke branch `main` sekarang (lengkap dengan `Closes #<id>` dan label `needs-review`) agar papan Kanban kampus otomatis bergerak dan Anda bisa langsung bersantai?"*
  Jika developer menyetujui, AI memanggil tool MCP GitHub untuk menerbitkan PR secara nyata dan menyematkan label `needs-review`.
* *Peringatan & Penawaran Interaktif Visual Smoke Test (Khusus Fallback):* Jika Tier 4 dialihkan ke fallback statis karena browser Playwright belum terpasang, wajib cetak persis callout penawaran di `references/review_visual_gate.md` Bagian 4.
* *Action Hook (Pertanyaan Pancingan Aksi Selanjutnya):* AI wajib memancing aksi berikutnya dengan menanyakan apakah developer ingin lanjut mengambil tiket berikutnya atau ada bagian teknis yang ingin didalami.
