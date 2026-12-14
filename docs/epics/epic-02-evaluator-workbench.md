---
epic_name: "Antrean Evaluator & Unified Split-Screen Review Workbench (E2-S2)"
created_at: "2026-12-14"
status: "IN_PROGRESS"
milestone: "Epik 2: Mesin AI Async, Meja Kerja Evaluator & Tata Kelola Dapur"
---

# EPIK: Antrean Evaluator & *Unified Split-Screen Review Workbench* (`E2-S2`)

## 1. Latar Belakang & Nilai Bisnis
Setelah `E2-S1` menghasilkan *AI Pre-Rating* asinkron (`waiting_for_review` atau *fallback* `ai_unavailable`), `Evaluator` memerlukan ruang antrean terurut serta *Unified Split-Screen Review Workbench* untuk memeriksa seluruh bukti privat (cover, screenshot, dokumen, pemutar video manual HTML5 via HTTP `Range`), membandingkan deklarasi developer vs bukti AI, mengisi *Manual Assessment* 8 indikator IGRS, hingga menetapkan keputusan resmi (`Approved / Classified`, `Revision Required`, atau `Rejected`) yang tercatat permanen di `rating_decisions` & `audit_logs` (`FR-08`, `FR-09`, `RULE-01`, `RULE-02`, `RULE-03`, `RULE-09`, `RULE-10`, `RULE-12`). Pemecahan *Split-Story Contract-First* memastikan seluruh skema relasi evaluasi, keputusan *append-only*, serta `docs/api/openapi.json` kokoh pada `E2-S2a` sebelum antarmuka Next.js *Split-Screen Workbench* (`E2-S2b`) dibangun di atasnya.

## 2. Konsensus Arsitektur & Invariant Inti
- **Conflict-of-Interest Guard (`RULE-05` / Separation of Duties):** Endpoint Evaluator dikunci ketat di `role:evaluator`. Seorang pengguna multi-role (`developer` + `evaluator`) dilarang keras mengklaim, menilai, atau memutuskan game milik `DeveloperProfile` dirinya sendiri (`403 SELF_EVALUATION_FORBIDDEN`, dan tersaring dari antrean aktif).
- **Atomic Claim Lock (`under_evaluation`):** Pengajuan berstatus `waiting_for_review` atau `ai_unavailable` harus diklaim (`POST /start`) di dalam `DB::transaction() + lockForUpdate()` sehingga terikat ke satu `evaluator_id`. Evaluator lain yang mencoba mengklaim atau menyimpan perubahan ditolak `409 EVALUATION_CLAIMED_BY_OTHER`.
- **Append-Only Decision History & `RULE-02`/`RULE-03`:** `rating_decisions` memblokir `updating` & `deleting` pada level model. Keputusan `approved` wajib menyertakan `age_category_id` aktif + seluruh 8 `classification_indicators` aktif terisi di `evaluation_details` + `decision_reason` min 10 karakter; menetapkan `games.official_age_category_id` & `game_versions.is_published_version = true` (melepas versi lama bila ada) tanpa mengubah `games.release_status`.
- **Pemisahan AI vs Keputusan Resmi (`RULE-01`):** Hasil AI (`ai_results`) hanya referensi internal peninjauan dan dicatat flag transparansi `ai_agreed` pada `rating_decisions`, tidak pernah menimpa keputusan manusia.

## 3. Master Checklist Pelaksanaan
- [x] **Fase 1 (`E2-S2a`):** Backend Evaluator Queue, Workbench API, Manual Assessment, Rating Decisions (`evaluations`, `evaluation_details`, `rating_decisions`), Anti-Self-Evaluation Guard & OpenAPI Contract (Target Modul: `backend/`, `docs/api/openapi.json`) — Status: Selesai (Issue #17)
- [ ] **Fase 2 (`E2-S2b`):** Frontend Next.js `/evaluator/queue`, *Unified Split-Screen Review Workbench* (`/evaluator/reviews/[id]` + Pemutar Video HTTP Range + Bukti AI + Assessment & Decision Form) & BFF Layer (Target Modul: `frontend/`) — Status: Planned

## 4. Log Perjalanan, Utang Teknis, & Keputusan Penting
- **2026-12-14 (`/feature-spec E2-S2a` — Issue #17 Diterbitkan):** Epik dipecah Contract-First menjadi `E2-S2a` (Backend Workbench & Decision Engine, Issue #17) dan `E2-S2b` (Frontend Split-Screen Workbench). Mengunci `role:evaluator`, guard anti-*self-evaluation*, claim lock `under_evaluation` (`lockForUpdate()`), full-sync 8 indikator sebelum `approved`, dan model *append-only* `rating_decisions`.
- **2026-12-14 (`/review` `E2-S2a` — Issue #17 Lulus QA):** Seluruh 5 endpoint Evaluator (`/evaluator/queue`, `/reviews/{submission}`, `/start`, `/assessment`, `/decision`), guard COI anti-bypass (`withTrashed()` studio + `submitted_by`), lock hierarchy deterministik anti-deadlock, *append-only* `RatingDecision` (`LogicException`), sinkronisasi `official_age_category` + `is_published_version`, dan `docs/api/openapi.json` (`0 Breaking Changes`) lulus **81/81 tes PHPUnit** (`786` asersi) & Pint; siap dilanjutkan ke Fase 2 (`E2-S2b` Frontend Split-Screen Workbench).
