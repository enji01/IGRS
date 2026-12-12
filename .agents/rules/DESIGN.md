---
trigger: model_decision
description: "Load whenever designing UI layouts, styling CSS/Tailwind/Flutter themes, selecting color tokens, typography, spacing, running /prototype, auditing visual UI quality, or recording Design Decision Records (DDR) for Integrated Game Rating System (IGRS)."
---
<!-- forge_meta: version="3.6.0" forged_at="2026-12-12" project="Integrated Game Rating System (IGRS)" updated_at="2026-12-12" -->
# DESIGN CONSTITUTION: Integrated Game Rating System (IGRS)

> 🎨 **KONSTITUSI VISUAL TUNGGAL PROYEK (KHUSUS FRONTEND / FULLSTACK)**
> Dokumen ini adalah kembaran `.agents/rules/ARCHITECTURE.md` khusus ranah visual & interaksi. Seluruh perancangan di `/prototype`, penulisan komponen di `/execute`, dan verifikasi di `/review` **WAJIB** tunduk pada 7 pilar di dokumen ini agar seluruh halaman aplikasi memiliki satu jiwa visual yang utuh (*Zero Frankenstein UI & Zero AI Slop*).

---

## 1. Creative North Star & Brand Tone
- **Arah Rasa & Karakter Visual Awal:** Civic Tech / Regulatory Slate: Latar terang bersih bernuansa dokumen institusi modern (Light-Only dengan permukaan slate netral kontras tinggi), deep navy/slate untuk kredibilitas lembaga evaluasi, kartu data presisi, dan lencana usia IGRS (SU, 3+, 7+, 13+, 15+, 18+) berdiferensiasi warna semantik yang tegas dan ramah pembaca.

## 2. Named Design Rules (Hukum Visual Bernama)
- **The Regulatory Separation Rule:** Lencana *Official Age Classification* IGRS (`SU`–`18+`) dan skor *Community Rating* (bintang/5-aspek) WAJIB berada di wadah visual terpisah dengan hierarki yang tegas—dilarang menyatukan keduanya menjadi satu angka.
- **The Accent Is Jewelry Rule:** Warna biru/slate aksen primer hanya digunakan untuk CTA utama, tab aktif, dan fokus navigasi; dilarang mewarnai latar belakang kartu atau panel besar dengan warna aksen jenuh.
- **The Contrast Floor Rule:** Seluruh teks fungsional, label lencana usia IGRS, dan metadata tabel wajib memenuhi rasio kontras WCAG AA (>= 4.5:1 teks normal, >= 3:1 teks besar).
- **The Tabular Data Rule:** Skor rating (mis. `4.4/5`), *confidence score* AI (`87%`), nomor versi (`v1.2.0`), tanggal, dan timestamp log wajib menggunakan `font-variant-numeric: tabular-nums` agar kolom angka tidak bergeser.

## 3. Color Tokens & Peran Semantik
- **Mode Tema:** **Light-Only** (permukaan terang bersih bergaya *Civic Tech / Regulatory Slate* untuk kredibilitas lembaga evaluasi & keterbacaan bukti teks/tabel panjang).
- **Surface Tokens:** `--bg-canvas: #F8FAFC` (Slate 50), `--bg-surface: #FFFFFF` (kartu & panel), `--bg-subtle: #F1F5F9` (Slate 100 untuk header tabel & sidebar).
- **Ink Tokens:** `--ink-primary: #0F172A` (Slate 900), `--ink-secondary: #475569` (Slate 600), `--ink-muted: #64748B` (Slate 500).
- **Brand & Accent:** `--brand-primary: #1E3A8A` (Deep Regulatory Navy), `--brand-hover: #1D4ED8`, `--border-default: #E2E8F0`.
- **Semantic & IGRS Age Badges:** `--state-success: #15803D` (`SU`/`3+`/`Approved`), `--state-info: #0369A1` (`7+`/`AI Completed`), `--state-warning: #B45309` (`13+`/`15+`/`Revision Required`/`AI Unavailable`), `--state-danger: #B91C1C` (`18+`/`Rejected`/`Violation`).

## 4. Typography Hierarchy & Scale
- **Pasangan Font:** `Plus Jakarta Sans` atau `Inter` untuk UI & Body (`14px`–`16px`, `line-height: 1.5–1.6`), `Space Grotesk` / `Plus Jakarta Sans` Bold untuk Display Heading (`24px`–`36px`, `letter-spacing: -0.02em`), dan `JetBrains Mono` untuk versi game, kode `FR/RULE`, timestamp, serta ID audit (`12px`–`13px`).
- **Lantai Ukuran Minimum:** Teks fungsional minimal `14px` (metadata sekunder/badge minimal `12px`, dilarang di bawah `12px`).

## 5. Elevation, Depth, & Shapes (Disiplin Border-Radius)
- **Flat-First with Crisp Borders:** Kartu katalog, panel *Split-Screen Workbench*, dan tabel audit menggunakan latar `#FFFFFF` + border `1px solid var(--border-default)` dengan shadow ultra-halus (`0 1px 2px rgba(15,23,42,0.04)`); shadow menengah hanya untuk modal/dropdown.
- **Radius Terukur:** Badge IGRS (`rounded-md` / `6px`), Input & Button (`rounded-lg` / `8px`), Card & Panel (`rounded-xl` / `12px`), Modal (`rounded-2xl` / `16px`). Dilarang memakai `rounded-3xl shadow-2xl` seragam.

## 6. Component Anatomy & 5 Mandatory States
- **Buttons & Tap Targets:** Primary CTA (`bg-brand-primary text-white`), Secondary (`border border-slate-300 bg-white`), Destructive (`bg-red-700 text-white`), tinggi minimal `40px` desktop / `44px` mobile (*touch target*), dengan ring fokus wajib `focus-visible:outline-2 focus-visible:outline-offset-2`.
- **Split-Screen Evaluator Workbench:** Panel kiri *scrollable* (tab aset privat, video player, bukti AI, *Content Feedback*) dan panel kanan *sticky* (form penilaian IGRS & tombol keputusan).
- **5 Status Wajib:** Setiap tabel, katalog, dan form wajib memiliki state eksplisit **Default, Loading (Skeleton), Empty (ilustrasi/pesan + CTA jelas), Error (pesan terarah + retry), dan Focus/Disabled**.

## 7. Do's & Don'ts + Lokasi Fisik Token
- **Do's:** Selalu tampilkan badge usia IGRS dengan label teks jelas (`13+`, `18+`) bukan ikon warna saja; pisahkan kartu *AI Pre-Rating* dengan banner peringatan *"Preliminary — Bukan Keputusan Resmi"*; jaga kepadatan informasi tetap bernapas di viewport `1280x680`.
- **Don'ts:** Dilarang memakai palet ungu-biru neon generik (*AI slop*); dilarang menaruh skor komunitas di atas atau sejajar menyatu dengan lencana klasifikasi resmi; dilarang menampilkan URL aset privat di DOM publik.
- **Single Source of Truth Token Visual:** `frontend/src/styles/design-tokens.css` (diimpor ke `frontend/src/app/globals.css`).

---

## 8. Protokol Perubahan Desain (Design Decision Records / DDR)
Dokumen ini dikalibrasi tuntas pada **Epik 0 (Pra-Sprint Bootstrap)**. Jika di tengah pengembangan tim menyepakati perubahan besar pada palet warna, pasangan font, atau anatomi komponen inti, AI dan UI Lead **WAJIB** mencatatnya sebagai entri DDR di bawah ini (dilarang mengubah gaya visual secara sepihak di satu halaman saja!):

```markdown
### [DDR-YYYY-MM-DD]: <Judul Perubahan Visual>
- **Status:** [Disahkan / Digantikan]
- **Alasan Perubahan:** <Mengapa penyesuaian visual ini dibutuhkan?>
- **Keputusan Token / Aturan Baru:** <Rincian perubahan palet/font/radius>
- **Komponen Terdampak:** <Daftar berkas/halaman yang diselaraskan>
```

<!-- DDR_LOG_START -->
<!-- Catatan: Entri DDR baru ditambahkan tepat di bawah baris ini dan dilindungi otomatis saat /forge-update. -->
<!-- DDR_LOG_END -->
