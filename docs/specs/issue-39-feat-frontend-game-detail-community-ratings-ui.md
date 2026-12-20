# Tech Spec (`Issue #39` / `E3-S2b`): Frontend Halaman Detail Game Publik (`/games/[slug]`) & Community Rating Form + BFF Layer

> **Kontrak Rujukan:** `docs/api/openapi.json` (`GET /v1/public/games/{slug}`, `GET /v1/public/games/{slug}/reviews`, `GET/PUT/DELETE /v1/games/{slug}/community-rating*`), `frontend/src/types/openapi.d.ts`, `PRD.md` (`FR-15`, `FR-16`, `RULE-01`, `RULE-02`, `RULE-03`, `RULE-06`, `RULE-11`), `.agents/rules/DESIGN.md`.

---

## 1. Keputusan Arsitektur (Otonom — Selaras Saran Mentor & Plan Review Guardrails)
1. **`[ADR-01]` SSR Halaman Dinamis Patuh `CacheComponents: true` (Next.js 16) & Urutan Anti-Oracle:**
   - `frontend/src/app/games/[slug]/page.tsx` menerima `params: Promise<{ slug: string }>` dan membungkus `<GameDetailContent paramsPromise={params} />` di dalam `<Suspense fallback={...}>` (tanpa `export const dynamic = "force-dynamic"`, tanpa membaca `params`/`cookies()` di luar `<Suspense>`).
   - `fetchPublicGameDetailPageState(slug)` memanggil `await connection()` terlebih dahulu, memvalidasi slug dengan regex `/^[a-z0-9-]{1,220}$/`, lalu memanggil `GET /api/v1/public/games/{slug}`. Jika tidak valid atau upstream membalas `404`, langsung memicu `notFound()` (`not-found.tsx` tidak memantulkan string `slug` mentah agar anti-oracle & bebas XSS). Gangguan non-404 merender panel error elegan (`unavailable`).
   - Hanya setelah detail game terbukti `ready`, SSR memeriksa cookie `igrs_auth_token` (opsional) untuk membaca `GET /api/v1/games/{slug}/community-rating/me`. Jika `me` membalas `401`, `403` (`ACCOUNT_SUSPENDED` / `EMAIL_NOT_VERIFIED` / `ACCOUNT_UNAVAILABLE`), `429`, atau `5xx`, halaman **tidak** melakukan redirect ke `/login` atau menghapus cookie di SSR publik melainkan menurunkan status form secara aman ke `guest` (atau notice non-blocking di `CommunityRatingSection`).
   - SSR juga memuat halaman awal `GET /api/v1/public/games/{slug}/reviews?page=1&per_page=10&sort=latest` secara paralel (atau aman gagal menjadi empty list) agar halaman ter-render utuh di HTML awal.
2. **`[ADR-02]` Proxy URL Aset Ketat, Sanitasi Payload, & Reuse `<AvatarBadge>`:**
   - `buildPublicAssetProxyUrl()` menerima `number | string | null | undefined` (`^\d+$` integer positif aman) dan menulis ulang URL ke `/api/public/assets/${id}`. Screenshot dengan ID tidak valid disaring keluar agar URL Laravel tidak pernah lolos ke DOM.
   - `sanitizePublicReviewsPayload()` memakai `sanitizeAvatarUrl()` dari `@/lib/avatar-url`, memaksa `links: { first: null, last: null, prev: null, next: null }`, membuang `meta.path` dan `meta.links`, serta merender avatar via `<AvatarBadge>` (`referrerPolicy="no-referrer"` + monogram fallback).
   - `sanitizePublicGameDetailPayload()` menormalisasi nullable `studio`, `official_age_category`, `published_version`, array `genres`/`platforms` (toleran terhadap `Resource[] | string[]`), serta memetakan `community_rating_summary.distribution` `"5".."1"` menjadi integer eksplisit.
3. **`[ADR-03]` Rute BFF Publik & Mutasi Terautentikasi (`validateSameOriginMutation` & `"session_only"`):**
   - `GET /api/public/games/[slug]/reviews`: validasi slug (`/^[a-z0-9-]{1,220}$/` -> `404 PUBLIC_GAME_NOT_FOUND`), clamp `per_page` (`1..20`), validasi `sort` (`latest` | `highest` | `lowest`), kirim `has_review=1` hanya jika bernilai true, lalu kembalikan payload hasil `sanitizePublicReviewsPayload()`.
   - `GET /api/games/[slug]/community-rating/me`: validasi slug, cek `AUTH_COOKIE_NAME` (`401` jika kosong), forward ke Laravel, dan pakai `relayUpstreamJson(request, upstream, { clearCookieOnAuthError: "session_only" })`.
   - `PUT /api/games/[slug]/community-rating`: validasi slug, WAJIB memanggil `validateMutationPayload(request, upsertCommunityRatingSchema)`, cek `AUTH_COOKIE_NAME`, forward `PUT` ke Laravel dengan `{ clearCookieOnAuthError: "session_only" }`.
   - `DELETE /api/games/[slug]/community-rating`: validasi slug, WAJIB memanggil `validateSameOriginMutation(request)` **tanpa** `parseJsonBody`/`validateMutationPayload` (karena `DELETE` tidak mengirim body JSON), cek `AUTH_COOKIE_NAME`, forward `DELETE` ke Laravel dengan `{ clearCookieOnAuthError: "session_only" }`.
4. **`[ADR-04]` Pemisahan Visual Keras *Official IGRS* vs *Community Rating* (`RULE-01` & `RULE-02`):**
   - **Zona A (`Klasifikasi Usia Resmi IGRS`):** Lencana `IgrsAgeBadge` ukuran `md`, nama & deskripsi kategori resmi, versi terbit (`published_version` `font-mono tabular-nums`), daftar `official_content_indicators` (`none`/`mild`/`moderate`/`strong`), riwayat versi `approved` (`version_type`, `changelog`, `published_at`), serta penafian konteks simulasi `RULE-02` + tautan ke `/rating-guide`. Zero `ai_result`, zero `evaluator_notes`.
   - **Zona B (`Sinopsis & Galeri Screenshot`):** Cover hero 16:9 + galeri screenshot interaktif (thumbnail selector accessible + fallback saat gambar gagal).
   - **Zona C & D (`Penilaian Komunitas — Non-Resmi`):** Banner tegas pemisahan (`"Penilaian komunitas tidak memengaruhi klasifikasi usia resmi IGRS"`), ringkasan `overall_average` & `total_ratings` (`tabular-nums`), 5 bar aspek (`Gameplay`, `Visual`, `Audio`, `Cerita`, `Nilai`), histogram distribusi `"5".."1"`, Form Rating `RULE-06` (`UpsertCommunityRatingRequest`: `review_title` opsional `3..150` karakter, `review_body` opsional `10..2000` karakter wajib diisi jika `review_title` diisi, trim `""` -> `null`), serta daftar ulasan paginasi yang sinkron otomatis pasca `PUT`/`DELETE` (memperbarui `summary` langsung dari respons mutasi + memanggil ulang `GET /api/public/games/[slug]/reviews`).

---

## 2. Overnight UI Contract (`Satu Blok = Satu State`, `0 Copy Leak`, A11y & Mobile `375x667`)
- **State Form Mutasi Rating (`RULE-06`, saling eksklusif):**
  1. `guest`: Banner informatif + tombol `<Link href={"/login?redirect=" + encodeURIComponent("/games/" + game.slug)}>Masuk untuk Memberi Rating</Link>`.
  2. `coi_blocked`: Notice read-only (`COI_SELF_RATING_FORBIDDEN` / `COI_EVALUATOR_CONFLICT_FORBIDDEN` / `PLAYER_ROLE_REQUIRED`) tanpa tombol mutasi.
  3. `eligible`: 5 baris `role="radiogroup"` (`Gameplay`, `Visual`, `Audio`, `Cerita`, `Nilai`) yang menumpuk vertikal di mobile (`flex-col gap-2 sm:flex-row sm:items-center sm:justify-between`) dengan 5 tombol `role="radio"` `aria-checked` berukuran sentuh `min-h-11 min-w-11 sm:min-h-10 sm:min-w-10`, pratinjau rata-rata `tabular-nums`, `review_title` (`maxLength={150}`), `review_body` (`maxLength={2000}`), tombol submit & hapus rating (konfirmasi inline).
- **Integrasi Katalog (`PublicGameCard`):**
  - Menghubungkan judul `<Link href={`/games/${encodeURIComponent(game.slug)}`}>` + tautan `Lihat Detail` (bukan membungkus seluruh isi `<article>` dalam `<a>` demi A11y), serta memperbarui asersi lama di `frontend/tests/unit/public-catalog-ui.test.tsx`.
- **Responsivitas (`1280x680` & `375x667`) & `DESIGN.md`:**
  - Teks >= `12px` (`text-xs`), seluruh angka rating/versi/tanggal memakai `tabular-nums`, thumbnail screenshot membungkus bersih (`flex-wrap` atau `min-w-0 overflow-x-auto`) agar horizontal overflow = 0px.

---

## 3. Rencana Berkas & Verifikasi
- **Validators & Server:** `frontend/src/lib/validators/public-catalog.ts`, `frontend/src/lib/public-server.ts`
- **BFF Routes:** `frontend/src/app/api/public/games/[slug]/reviews/route.ts`, `frontend/src/app/api/games/[slug]/community-rating/me/route.ts`, `frontend/src/app/api/games/[slug]/community-rating/route.ts`
- **Components & Pages:** `frontend/src/components/public/{PublicGameCard,GameDetailView,ScreenshotGallery,CommunityRatingSection,CommunityRatingForm}.tsx`, `frontend/src/app/games/[slug]/{page,not-found}.tsx`
- **Tests & E2E Mock:** `frontend/tests/unit/{public-catalog-ui.test.tsx,game-detail-community-ratings.test.tsx}`, `frontend/e2e/mock-laravel-server.mjs`, `frontend/e2e/public-game-detail-community-rating.spec.ts`
