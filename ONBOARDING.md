# ONBOARDING & ENVIRONMENT SETUP — Integrated Game Rating System (IGRS)

Panduan langkah demi langkah untuk menyiapkan lingkungan kerja lokal **Integrated Game Rating System (IGRS)** sebelum menjalankan **Epik 0 (Bootstrap)** dan masuk ke siklus pengembangan fitur Epik 1–3.

> **Referensi Utama Proyek:**
> - Spesifikasi Bisnis & Aturan (`RULE-N`, `FR-N`): [PRD.md](./PRD.md)
> - Peta Jalan Eksekusi (`E0`–`E3`): [ROADMAP.md](./ROADMAP.md)
> - Arsitektur Teknis: [.agents/rules/ARCHITECTURE.md](./.agents/rules/ARCHITECTURE.md)
> - Konstitusi Visual (*Civic Tech / Regulatory Slate*): [.agents/rules/DESIGN.md](./.agents/rules/DESIGN.md)

---

## 1. Prasyarat Wajib: Runtime Python 3.8+ (0 `pip install` untuk Skrip FORGE)
Seluruh skrip otomasi dan audit FORGE (`.agents/skills/*/scripts/*.py` seperti `classify_blast_radius.py`, `api_linter.py`, `api_scorecard.py`, `breaking_change_detector.py`, `finish_lint.py`, dan `changelog_generator.py`) ditulis menggunakan **Python Standard Library murni** — kamu **tidak perlu** menjalankan `pip install` apa pun untuk menjalankan skrip konstitusi AI.

Verifikasi Python di terminal:
```bash
python --version
```
*(Target minimal: `Python 3.8+`)*

Jika belum terpasang:
- **Windows (PowerShell):**
  ```powershell
  winget install Python.Python.3.12
  ```
  *(Pastikan opsi **"Add Python to PATH"** tercentang bila menginstal manual, lalu buka ulang terminal).*
- **macOS:**
  ```bash
  brew install python3
  ```

---

## 2. Aktivasi Panca Indera AI (LSP & MCP Global Configuration)
> **Aturan Penting Antigravity:**
> Antigravity **HANYA** membaca konfigurasi server MCP dari berkas global **`~/.gemini/config/mcp_config.json`** (atau profil MCP aktif jika memakai wrapper berprofil terisolasi), dan **TIDAK** memuat langsung dari dalam folder repositori proyek.

Berkas [`.agents/mcp_config.example.json`](./.agents/mcp_config.example.json) disediakan sebagai *template* aman (100% *placeholder*, bebas token asli). File `.agents/mcp_config.json` juga sudah otomatis masuk ke [`.gitignore`](./.gitignore) sebagai jaring pengaman ganda.

### Langkah Aktivasi:
1. Buka berkas global `~/.gemini/config/mcp_config.json` (di Windows: `C:\Users\<USER>\.gemini\config\mcp_config.json`).
2. Salin atau gabungkan entri `"mcpServers"` dari `.agents/mcp_config.example.json` ke berkas global tersebut.
3. Ganti seluruh *placeholder* dengan kredensial lokal milikmu:
   - `<YOUR_GITHUB_PAT>` ➔ *GitHub Personal Access Token* (scope `repo`)
   - `<YOUR_DB_USER>`, `<YOUR_DB_PASSWORD>`, `<YOUR_IGRS_DB_NAME>` ➔ kredensial MySQL 8.0 lokalmu (Laragon)
   - `<YOUR_PENPOT_MCP_KEY>` ➔ token akun Penpot (`design.penpot.app`)
4. **DILARANG KERAS** menaruh token asli di dalam berkas repositori Git mana pun.
5. Pastikan **Agent-LSP** aktif di IDE/Antigravity untuk bahasa **PHP**, **TypeScript**, dan **Python** agar fitur *jump to definition* dan diagnostik tipe berjalan akurat.

---

## 3. Setup Toolchain Stack & OpenAPI Spec Exporter (`production`)

### A. Backend Core (Laravel 11 + MySQL 8.0 + Scramble OpenAPI)
Prasyarat dasar: **PHP 8.2+**, **Composer**, dan **MySQL 8.0** (serta **Redis** atau driver database untuk `Laravel Queue` — tersedia di Laragon).

Di Epik 0 (`E0-02`), setelah proyek Laravel dibuat di folder `backend/`, pasang **Dedoc Scramble** untuk mengekspor kontrak OpenAPI otomatis:
```bash
composer require dedoc/scramble
php artisan scramble:export --path=../docs/api/openapi.json
```
*(Setiap kali ada perubahan endpoint Laravel API, jalankan ulang ekspor ke `docs/api/openapi.json` agar tipe TypeScript di Next.js dan skrip `api_linter.py` tetap sinkron).*

### B. Python FastAPI AI Service (Analisis Teks + Screenshot)
Pada folder `ai-service/`, siapkan virtual environment Python terpisah khusus dependensi FastAPI:
```bash
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
pip install fastapi uvicorn httpx pydantic pytest ruff
```
FastAPI otomatis menyediakan spesifikasi OpenAPI di endpoint `/openapi.json` untuk diekspor ke `docs/api/ai-openapi.json` bila dibutuhkan.

### C. Frontend Web (Next.js App Router + Tailwind CSS)
Pada folder `frontend/`, prasyarat dasar adalah **Node.js 20+ (LTS)** dan `npm`/`pnpm`.

---

## 4. Toolchain UI Web (`Playwright` & `Penpot MCP`)

### A. Playwright Visual Smoke & Multi-Viewport (`1280x680` & `375x667`)
Setelah folder `frontend/` diinisialisasi pada Epik 0, pasang Playwright untuk pengujian interaktif & regresi visual di `/review`:
```bash
npm install -D @playwright/test
npx playwright install chromium
```
*(Jika belum sempat terpasang saat sesi awal, `/review` memiliki mekanisme **Graceful Fallback** ke Static Visual Inspection dengan panduan pemasangan ulang).*

### B. Penpot MCP (Untuk Gerbang `/prototype`)
- **Jalur Utama — Remote Hosted (`design.penpot.app`, 0 clone & 0 server lokal):**
  Gunakan properti resmi **`"url"`** (*Streamable HTTP*, bukan `"serverUrl"`) di `~/.gemini/config/mcp_config.json`:
  ```json
  "penpot": {
    "url": "https://design.penpot.app/mcp/stream?userToken=<YOUR_PENPOT_MCP_KEY>"
  }
  ```
  Saat menjalankan `/prototype`, pastikan **tab kanvas file desain di browser `design.penpot.app` sedang aktif terbuka** dan toolbar/plugin MCP berstatus **`Connected`**. *(Jika muncul error `No plugin instance connected for user token`, cek kecocokan `userToken` & pastikan tab kanvas Penpot masih aktif).*
- **Jalur Alternatif — Self-Hosted / Local Server (`penpot/penpot-mcp`):**
  Jika menjalankan server lokal (`npm run start:all`), arahkan `"url"` ke `http://localhost:4401/mcp`, pastikan port `4400`, `4401`, dan `4402` tidak diblokir firewall, serta matikan shield/pemblokir WebSocket lokal pada browser.

### C. Kalibrasi Awal `DESIGN.md` (1x Saat Epik 0)
Pada **Epik 0 (`E0-02`)**, gunakan aturan palet *Civic Tech / Regulatory Slate* di [`.agents/rules/DESIGN.md`](./.agents/rules/DESIGN.md) untuk menerbitkan `frontend/src/styles/design-tokens.css` (dapat dibantu skrip `.agents/skills/project-prototype/scripts/design_token_generator.py` atau referensi desain UI sekali saja sebelum di-commit ke `main`).

---

## 5. Catatan Literasi *Adversarial Review Sub-Agent* (`0 Instalasi`)
Karena proyek ini berjalan pada tier **`production`**, pada tiket yang menyentuh logika domain, skema database, endpoint API, RBAC, atau berdampak ke $\ge 4$ berkas di fase **`/plan`** dan **`/review`**, AI akan secara otomatis menjalankan tinjauan **Adversarial Review 3-Lensa** (*Saboteur*, *New Hire*, dan *Security Auditor*) untuk mencari celah tersembunyi sebelum kode disahkan.

Fitur ini berjalan langsung di lapisan orkestrasi AI bergaya mentor yang suportif dan **tidak memerlukan instalasi plugin atau library tambahan apa pun** di komputermu.

---

## Checklist Siap Tempur (Epik 0)
- [ ] `python --version` menampilkan `3.8+`
- [ ] `~/.gemini/config/mcp_config.json` terisi dari template `.agents/mcp_config.example.json`
- [ ] `git init` & commit awal `PRD.md`, `ROADMAP.md`, `ONBOARDING.md`, `.gitignore`, dan `.agents/` (selain file rahasia) ke cabang `main`
- [ ] Jalankan **E0-02** (inisialisasi skeleton `backend/`, `frontend/`, `ai-service/`, OpenAPI baseline, & `design-tokens.css`) langsung tanpa SOP `/feature-spec`–`/review`
- [ ] Mulai **Epik 1 (`E1-S1`)** lewat gerbang resmi **`/feature-spec E1-S1`**!
