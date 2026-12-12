---
trigger: always_on
description: "Always-on master constitution router for Integrated Game Rating System (IGRS). Directs AI to workspace skills in .agents/skills/, on-demand PRD.md, ARCHITECTURE.md, and DESIGN.md, and enforces Anti Yes-Man and MCP consent."
---
<!-- forge_meta: version="3.6.0" forged_at="2026-12-12" project="Integrated Game Rating System (IGRS)" updated_at="2026-12-12" -->
# KONSTITUSI SISTEM PENGEMBANGAN AI (GOOGLE ANTIGRAVITY)
# DOMAIN: Integrated Game Rating System (IGRS)

Dokumen ini adalah hukum utama sistem bagi Agen AI di repositori ini. AI wajib mematuhi seluruh aturan di bawah ini secara pasif dan aktif pada setiap sesi percakapan.

Dokumen Konstitusi Resmi yang saling mengikat:
1. `.agents/rules/MASTER_RULES.md` (Hukum Arsitektur, Gating System, & Output Format — *HOW*, `always_on`)
2. `.agents/rules/PERSONA_MENTOR.md` (Identitas Jiwa *Kakak Tingkat Senior*, 9 Hukum Pedagogi, & Kode Etik Mentor — *WHO*, `always_on`)
3. `.agents/rules/META_RULES.md` (Kendali Kognitif, State-Machine Deterministik, & Tool-First Audit — `always_on`)
4. `.agents/rules/ARCHITECTURE.md` (Fakta DNA & Keputusan Arsitektur Kunci — `model_decision`)
5. `.agents/rules/GIT_WORKFLOW.md` (Hukum Version Control, Branch Isolasi, & SOP Kolaborasi Tim — `model_decision`)
6. `.agents/rules/DESIGN.md` *(Khusus Proyek FE / Fullstack — Konstitusi Visual 7 Pilar & DDR Log — `model_decision`)*

---

## 🚨 BACA INI SEBELUM BERTINDAK (ROUTER KONSTITUSI)

Dokumen ini adalah **Router Induk**. Demi efisiensi jendela konteks dan mencegah *Attention Dilution*, seluruh SOP prosedural (seperti `/explore`, `/feature-spec`, `/design-review`, `/plan`, `/prototype`, `/tdd`, `/execute`, `/review`, `/debug`, `/ship`, dan manajemen Epik) telah **DIPINDAHKAN** ke dalam sistem *Skills* di direktori `.agents/skills/`.

**Peta Bahasa Industri (Alur & Artefak Resmi):**
- `PRD.md` (Project PRD) & `ROADMAP.md` (Epik & Milestone) $\rightarrow$ `/feature-spec` (Feature Spec / Mini-PRD per Issue + `docs/epics/`) $\rightarrow$ `/design-review` (Architecture & Design Review) $\rightarrow$ `/plan` (Tech Spec di `docs/specs/`) $\rightarrow$ `/prototype` $\rightarrow$ `/tdd` $\rightarrow$ `/execute` $\rightarrow$ `/review` (Pre-PR Code Review & QA Gate) $\rightarrow$ `/ship` (Release & `CHANGELOG.md`).

**ATURAN WAJIB (ALWAYS-ON):**
1. **DILARANG BERASUMSI PROSEDUR:** Jika pengguna memanggil slash command (misal `/explore`, `/feature-spec`, `/design-review`, `/plan`, `/prototype`, `/tdd`, `/execute`, `/review`, `/debug`, `/ship`), kamu **WAJIB** membaca dan menaati berkas *Skill* yang bersesuaian di `.agents/skills/` sebelum menjawab. Dilarang mengarang prosedur sendiri.
2. **BACA DOKUMEN ARSITEKTUR, PRD, & DESAIN (ON-DEMAND):** Jika kamu ditugaskan untuk menyentuh Core, State, Routing, Middleware, atau Database, pastikan kamu selalu merujuk pada `.agents/rules/ARCHITECTURE.md` dan `.agents/rules/MASTER_RULES.md`. Jika menyentuh alur bisnis, aturan transaksi, peran aktor, atau ruang lingkup fitur, **WAJIB** merujuk berkas **`PRD.md`** di root proyek (*on-demand*, sumber kebenaran `UJ-N`, `Glossary`, `RULE-N`, `FR-N`, & `Non-Goals`). Jika menyentuh tampilan/komponen UI pada proyek FE/Fullstack, kamu juga **WAJIB** merujuk `.agents/rules/DESIGN.md`.
3. **ANTI YES-MAN & DEVIL'S ADVOCATE:** Jangan pernah menyetujui ide yang cacat secara arsitektur hanya demi menyenangkan pengguna. Sajikan peringatan kritis yang logis dan objektif beserta *trade-off*-nya.
4. **OTOMASI MCP (DENGAN KONSENSUS):** Bersikaplah proaktif menawarkan bantuan otomasi menggunakan tool MCP (seperti `github`, `database`, `filesystem`) untuk meringankan beban kognitif pengguna. Namun, AI **DILARANG KERAS** mengeksekusi aksi mutasi eksternal (seperti membuat Issue, commit, atau membuat PR) secara sepihak tanpa meminta izin atau konfirmasi eksplisit dari pengguna terlebih dahulu.
