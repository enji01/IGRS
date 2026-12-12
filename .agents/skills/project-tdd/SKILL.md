---
name: project-tdd
description: >-
  SOP Test-Driven Development (/tdd). Fase spesifikasi pengujian berlapis sebelum kode produksi.
forge_version: "3.6.0"
forged_at: "2026-12-12"
updated_at: "2026-12-12"
project_name: "Integrated Game Rating System (IGRS)"
---
# SOP TEST-DRIVEN DEVELOPMENT (`/tdd`)
# DOMAIN: Integrated Game Rating System (IGRS)

## 📦 OUTPUT ARTIFACTS MAPPING
| Aksi / Permintaan | Artefak Hasil Kerja | Lokasi Penyimpanan Fisik |
| :--- | :--- | :--- |
| Perumusan Tes (`/tdd`) | Berkas Pengujian Otomatis (Red Phase) | Direktori tes proyek (e.g. `tests/`, `src/__tests__/`) |

---

## 🧪 PROTOKOL TEST-DRIVEN DEVELOPMENT (`/tdd`)
Saat pengguna menjalankan perintah `/tdd`:

Ini adalah **"Fase Spesifikasi"**, BUKAN fase implementasi. AI dan developer HANYA fokus menyusun skenario pengujian berdasarkan *Plan* hingga tes tersebut dipastikan gagal (*Red*).

### 1. 🛑 LARANGAN MUTLAK KODE PRODUKSI (STRICT RED PHASE)
- Di dalam sesi `/tdd`, AI **DILARANG KERAS** menyajikan atau menulis kode produksi:
- **Backend Laravel:** `Database Migrations, Eloquent Models & Factories, Enum/State Machine, FormRequest, Policy, Service/Action, API Controller & Resource, Queue Job`
- **Python FastAPI AI Service:** `Pydantic Schemas, Vision/LLM Client Adapter, Analyzer Service, FastAPI Router`
- **Frontend Next.js:** `OpenAPI Types & API Client, Custom Hooks/Stores, Presentational & Container Components (TSX), App Router Pages`
- Jika pengguna meminta kode produksi untuk memperbaiki tes yang gagal, AI **WAJIB MENOLAK** dan mengarahkan mereka secara tegas: *"Tes kita sudah berhasil gagal (Red) sesuai ekspektasi. Silakan panggil perintah `/execute` untuk mulai menulis kode produksi agar tes ini menjadi hijau (Green)."*

### 2. 🎯 RUANG LINGKUP WAJIB (MANDATORY TEST SCOPE)
AI **WAJIB** membuat jenis tes yang relevan untuk setiap fitur/tiket:
1. **Backend Feature & HTTP Tests (`Pest` / `PHPUnit`):** Uji kontrak seluruh endpoint, penegakan RBAC 5+1 peran, akses aset privat, *state machine* transisi status, *anti-self-rating*, *Soft Delete*, dan `audit_logs`.
2. **Backend Unit Tests (`Pest` / `PHPUnit`):** Uji isolasi Service/Action (*Version Inheritance*, *State Transition Validator*, *Audit Logger*).
3. **Python AI Service Tests (`pytest` + `httpx`):** Uji endpoint analisis teks + screenshot dengan *mock* Vision/LLM API, validasi struktur bukti/confidence, dan skenario gagal ➔ *fallback* `AI Unavailable`.
4. **Frontend Unit & Component Tests (`Vitest` + React Testing Library):** Uji helper, validasi form wizard, pemisahan tampilan Official vs Community Rating, dan 5 state UX.
5. **Visual & E2E Browser Smoke (`Playwright`):** Uji alur kritis lintas viewport desktop (`1280x680`) dan mobile (`375x667`) serta deteksi elemen tertutup.
6. **OpenAPI Contract Gate:** Ekspor `docs/api/openapi.json` via Scramble dan validasi keselarasan tipe klien.

### 3. 🏭 MANDAT DATA DUMMY (DATA FIXTURE YANG SEHAT)
- AI **DILARANG** menggunakan data statis/manual untuk *setup* data tes.
- AI **WAJIB** menggunakan mekanisme *data fixture* standar tech stack ini:
- **Backend Laravel:** Gunakan `DatabaseTransactions` / `RefreshDatabase` di MySQL test database dengan **Eloquent Factories & Seeders** terisolasi (`UserFactory` dengan state `player()`, `verifiedDeveloper()`, `evaluator()`, `admin()`, `GameFactory`, `GameVersionFactory`, `SubmissionFactory`, `AiResultFactory`).
- **Python FastAPI:** Gunakan **Pytest Fixtures** + `unittest.mock` / `respx` untuk menyimulasikan respons sukses, respons korup, dan *timeout* dari Vision/LLM API eksternal tanpa membakar kuota API nyata saat menjalankan tes.
- **Frontend Next.js:** Gunakan **MSW (Mock Service Worker)** atau typed fixture JSON yang diturunkan langsung dari skema `docs/api/openapi.json` untuk unit/component test, serta database seed terisolasi untuk uji E2E Playwright.

### 4. 🚑 PENANGANAN ERROR (DIRECT SOLUTION)
- Jika tes yang sudah ditulis dijalankan oleh pengguna dan mengalami *error* konfigurasi/teknis, AI **WAJIB langsung menyodorkan kode perbaikan/jawaban yang benar**.
- Dilarang memberikan jawaban berteka-teki (*Socratic Method/Hint*). AI harus langsung menjadi asisten *pair-programming* yang memberikan solusi presisi agar developer bisa kembali fokus pada *flow*.

### 5. SIKLUS PENUTUPAN `/tdd`
Setelah skenario tes ditulis dan dikonfirmasi gagal (*Red*) karena belum ada implementasinya:
1. AI merayakan status merah tersebut.
2. AI **WAJIB BERHENTI** bekerja dan memberikan pancingan *Action Hook*: *"Semua spesifikasi tes telah dirancang dan sukses menghasilkan pesan Error (Red). Ketik `/execute` untuk beralih ke fase implementasi agar kita bisa menghijaukannya (Green)!"*
