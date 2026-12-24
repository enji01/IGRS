import http from "node:http";

const PORT = 4010;
const VALID_HASH = "a".repeat(40);

function createInitialState() {
  const createdAt = "2026-12-13T10:00:00+00:00";
  return {
    users: [
      {
        id: 1,
        full_name: "Demo Player",
        username: "demo_player",
        email: "player@example.com",
        password: "Password123",
        profile_picture: null,
        account_status: "active",
        email_verified_at: createdAt,
        roles: [{ id: 1, slug: "player", name: "Player" }],
        created_at: createdAt,
      },
      {
        id: 50,
        full_name: "Demo Developer",
        username: "demo_dev",
        email: "developer@example.com",
        password: "Password123",
        profile_picture: null,
        account_status: "active",
        email_verified_at: createdAt,
        roles: [
          { id: 1, slug: "player", name: "Player" },
          { id: 2, slug: "developer", name: "Developer" },
        ],
        created_at: createdAt,
      },
      {
        id: 60,
        full_name: "Nadia Evaluator IGRS",
        username: "demo_evaluator",
        email: "evaluator@igrs.test",
        password: "Password123",
        profile_picture: null,
        account_status: "active",
        email_verified_at: createdAt,
        roles: [
          { id: 1, slug: "player", name: "Player" },
          { id: 3, slug: "evaluator", name: "Evaluator" },
        ],
        created_at: createdAt,
      },
      {
        id: 51,
        full_name: "Studio Lain",
        username: "studio_lain",
        email: "studio51@example.com",
        password: "Password123",
        profile_picture: null,
        account_status: "active",
        email_verified_at: createdAt,
        roles: [
          { id: 1, slug: "player", name: "Player" },
          { id: 2, slug: "developer", name: "Developer" },
        ],
        created_at: createdAt,
      },
      {
        id: 52,
        full_name: "Budi Version Dev",
        username: "budi_version",
        email: "versiondev@example.com",
        password: "Password123",
        profile_picture: null,
        account_status: "active",
        email_verified_at: createdAt,
        roles: [
          { id: 1, slug: "player", name: "Player" },
          { id: 2, slug: "developer", name: "Developer" },
        ],
        created_at: createdAt,
      },
      {
        id: 99,
        full_name: "Sari Admin",
        username: "sari_admin",
        email: "admin@example.com",
        password: "Password123",
        profile_picture: null,
        account_status: "active",
        email_verified_at: createdAt,
        roles: [
          { id: 1, slug: "player", name: "Player" },
          { id: 4, slug: "admin", name: "Administrator" },
        ],
        created_at: createdAt,
      },
      {
        id: 77,
        full_name: "Arsip Test User",
        username: "arsip_user",
        email: "arsip@example.com",
        password: "Password123",
        profile_picture: null,
        account_status: "active",
        email_verified_at: createdAt,
        roles: [{ id: 1, slug: "player", name: "Player" }],
        created_at: createdAt,
        deleted_at: createdAt,
      },
    ],
    developerProfiles: [
      {
        id: 1,
        user_id: 99,
        studio_name: "Admin Self Studio",
        country: "Indonesia",
        website_url: "https://admin-self.example.com/",
        contact_email: "admin-studio@example.com",
        contact_phone: "+62-811-2233",
        supporting_document_note: "Studio uji untuk guard self-verification.",
        verification_status: "pending",
        verified_by: null,
        verified_at: null,
        rejection_reason: null,
        deleted_at: null,
        created_at: createdAt,
        updated_at: createdAt,
      },
      {
        id: 50,
        user_id: 50,
        studio_name: "Nusantara Verified Studio",
        country: "Indonesia",
        website_url: "https://nusantara.example.com/",
        contact_email: "dev@nusantara.id",
        contact_phone: "+62-812-0000",
        supporting_document_note: "Verified studio.",
        verification_status: "verified",
        verified_by: 99,
        verified_at: createdAt,
        rejection_reason: null,
        deleted_at: null,
        created_at: createdAt,
        updated_at: createdAt,
      },
      {
        id: 51,
        user_id: 51,
        studio_name: "Garuda Nusantara Games",
        country: "Indonesia",
        website_url: "https://garudagames.example.com/",
        contact_email: "hello@garudagames.id",
        contact_phone: "+62-813-9999",
        supporting_document_note: "Verified studio for evaluator E2E.",
        verification_status: "verified",
        verified_by: 99,
        verified_at: createdAt,
        rejection_reason: null,
        deleted_at: null,
        created_at: createdAt,
        updated_at: createdAt,
      },
      {
        id: 52,
        user_id: 52,
        studio_name: "Archipelago Games E2E",
        country: "Indonesia",
        website_url: "https://archipelago.example.com/",
        contact_email: "dev@archipelago.id",
        contact_phone: "+62-814-8888",
        supporting_document_note: "Verified studio for version/revision E2E.",
        verification_status: "verified",
        verified_by: 99,
        verified_at: createdAt,
        rejection_reason: null,
        deleted_at: null,
        created_at: createdAt,
        updated_at: createdAt,
      },
    ],
    classificationCategories: [
      { id: 1, code: "SU", name: "Semua Umur", min_age: 0, description: "Cocok untuk segala usia.", sort_order: 1 },
      { id: 2, code: "3+", name: "Usia 3+ Tahun", min_age: 3, description: "Konten anak usia dini.", sort_order: 2 },
      { id: 3, code: "7+", name: "Usia 7+ Tahun", min_age: 7, description: "Fantasi ringan.", sort_order: 3 },
      { id: 4, code: "13+", name: "Usia 13+ Tahun", min_age: 13, description: "Kekerasan fantasi ringan hingga sedang.", sort_order: 4 },
      { id: 5, code: "15+", name: "Usia 15+ Tahun", min_age: 15, description: "Tema dewasa menengah.", sort_order: 5 },
      { id: 6, code: "18+", name: "Usia 18+ Tahun", min_age: 18, description: "Konten dewasa.", sort_order: 6 },
    ],
    genres: [
      { id: 1, slug: "action", name: "Action" },
      { id: 2, slug: "rpg", name: "RPG" },
    ],
    platforms: [
      { id: 1, slug: "pc", name: "PC" },
      { id: 2, slug: "android", name: "Android" },
    ],
    classificationIndicators: [
      {
        id: 1,
        code: "violence",
        name: "Kekerasan",
        description: "Adegan pertarungan dalam permainan.",
        sort_order: 1,
        is_active: true,
        default_min_age_category: { id: 4, code: "13+", name: "13+", min_age: 13 },
      },
      {
        id: 2,
        code: "strong_language",
        name: "Bahasa Kasar",
        description: "Dialog bernada kasar dalam teks atau audio.",
        sort_order: 2,
        is_active: true,
        default_min_age_category: { id: 4, code: "13+", name: "13+", min_age: 13 },
      },
    ],
    submissions: [
      {
        id: 500,
        game_id: 500,
        developer_profile_id: 50,
        submitted_by: 50,
        title: "Pendekarverified Draft",
        slug: "pendekarverified-draft",
        description: "Game aksi siap kirim milik studio terverifikasi untuk E2E submit.",
        publisher_name: "Nusantara Pub",
        game_mode: "single_player",
        primary_language: "Indonesian",
        genre_ids: [1],
        platform_ids: [1],
        version_number: "1.0.0",
        changelog: "Initial verified build",
        attempt_number: 1,
        status: "draft",
        submitted_at: null,
        created_at: createdAt,
        updated_at: createdAt,
        assets: [
          {
            id: 901,
            submission_id: 500,
            asset_type: "cover",
            visibility: "private",
            original_filename: "cover.png",
            mime_type: "image/png",
            file_size_bytes: 67,
            sort_order: 0,
            stream_url: `http://127.0.0.1:${PORT}/api/v1/assets/901`,
            bytes: Buffer.from(
              "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
              "base64",
            ),
          },
          {
            id: 902,
            submission_id: 500,
            asset_type: "screenshot",
            visibility: "private",
            original_filename: "shot1.png",
            mime_type: "image/png",
            file_size_bytes: 67,
            sort_order: 0,
            stream_url: `http://127.0.0.1:${PORT}/api/v1/assets/902`,
            bytes: Buffer.from(
              "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
              "base64",
            ),
          },
        ],
        content_declaration: {
          id: 701,
          submission_id: 500,
          declared_by: 50,
          additional_notes: "Lengkap.",
          confirmed_accurate: true,
          declared_at: createdAt,
          details: [
            { id: 801, indicator_id: 1, is_present: false, severity: "none", developer_notes: null },
            { id: 802, indicator_id: 2, is_present: false, severity: "none", developer_notes: null },
          ],
        },
      },
      {
        id: 501,
        game_id: 501,
        developer_profile_id: 50,
        submitted_by: 50,
        title: "Draft Uji Hapus",
        slug: "draft-uji-hapus",
        description: "Draft sementara untuk menguji penghapusan permanen di E2E.",
        publisher_name: null,
        game_mode: "single_player",
        primary_language: "Indonesian",
        genre_ids: [1],
        platform_ids: [1],
        version_number: "1.0.0",
        changelog: null,
        attempt_number: 1,
        status: "draft",
        submitted_at: null,
        created_at: createdAt,
        updated_at: createdAt,
        assets: [],
        content_declaration: null,
      },
      {
        id: 502,
        game_id: 502,
        developer_profile_id: 51,
        submitted_by: 51,
        title: "Ksatria Samudra E2E",
        slug: "ksatria-samudra-e2e",
        description: "Game aksi petualangan laut dengan pertarungan pedang melawan bajak laut.",
        publisher_name: "Garuda Publishing",
        game_mode: "single_player",
        primary_language: "Indonesian",
        genre_ids: [1, 2],
        platform_ids: [1],
        version_number: "1.0.0",
        changelog: "Rilis evaluasi perdana.",
        attempt_number: 1,
        status: "waiting_for_review",
        submitted_at: createdAt,
        created_at: createdAt,
        updated_at: createdAt,
        official_age_category: null,
        assets: [
          {
            id: 911,
            submission_id: 502,
            asset_type: "cover",
            visibility: "private",
            original_filename: "ksatria-cover.png",
            mime_type: "image/png",
            file_size_bytes: 67,
            sort_order: 0,
            stream_url: `http://127.0.0.1:${PORT}/api/v1/assets/911`,
            bytes: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=", "base64"),
          },
          {
            id: 912,
            submission_id: 502,
            asset_type: "screenshot",
            visibility: "private",
            original_filename: "combat-evidence.png",
            mime_type: "image/png",
            file_size_bytes: 67,
            sort_order: 1,
            stream_url: `http://127.0.0.1:${PORT}/api/v1/assets/912`,
            bytes: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=", "base64"),
          },
          {
            id: 913,
            submission_id: 502,
            asset_type: "gameplay_video",
            visibility: "private",
            original_filename: "gameplay-demo.mp4",
            mime_type: "video/mp4",
            file_size_bytes: 32,
            sort_order: 2,
            stream_url: `http://127.0.0.1:${PORT}/api/v1/assets/913`,
            bytes: Buffer.from("00000018667479706d703432000000006d70343269736f6d", "hex"),
          },
          {
            id: 914,
            submission_id: 502,
            asset_type: "audio",
            visibility: "private",
            original_filename: "voice-cutscene.mp3",
            mime_type: "audio/mpeg",
            file_size_bytes: 12,
            sort_order: 3,
            stream_url: `http://127.0.0.1:${PORT}/api/v1/assets/914`,
            bytes: Buffer.from("49443303000000000000", "hex"),
          },
          {
            id: 915,
            submission_id: 502,
            asset_type: "document",
            visibility: "private",
            original_filename: "rating-notes.pdf",
            mime_type: "application/pdf",
            file_size_bytes: 16,
            sort_order: 4,
            stream_url: `http://127.0.0.1:${PORT}/api/v1/assets/915`,
            bytes: Buffer.from("%PDF-1.4\n%%EOF\n"),
          },
        ],
        content_declaration: {
          id: 702,
          submission_id: 502,
          declared_by: 51,
          additional_notes: "Pertarungan pedang melawan bajak laut.",
          confirmed_accurate: true,
          declared_at: createdAt,
          details: [
            { id: 803, indicator_id: 1, is_present: true, severity: "moderate", developer_notes: "Pertarungan pedang." },
            { id: 804, indicator_id: 2, is_present: false, severity: "none", developer_notes: null },
          ],
        },
        ai_result: {
          id: 301,
          submission_id: 502,
          status: "completed",
          recommended_category_id: 4,
          recommended_age_code: "13+",
          overall_confidence: 0.87,
          ai_provider: "heuristic",
          ai_model_version: "igrs-heuristic-v1",
          uncertainty_notes: "Video gameplay, audio, dan dokumen PDF tidak dianalisis AI pada MVP (RULE-04).",
          requires_human_review: true,
          findings: [
            {
              indicator_code: "violence",
              detected: true,
              severity: "moderate",
              confidence_score: 0.87,
              evidence_asset_ids: [912],
              notes: "Terdeteksi pertarungan senjata tajam.",
            },
            {
              indicator_code: "strong_language",
              detected: false,
              severity: "none",
              confidence_score: 0.84,
              evidence_asset_ids: [],
              notes: "Tidak ada kata kunci bahasa kasar.",
            },
          ],
          analyzed_at: createdAt,
          updated_at: createdAt,
        },
        evaluation: null,
        decisions: [],
      },
      {
        id: 503,
        game_id: 503,
        developer_profile_id: 51,
        submitted_by: 51,
        title: "Jejak Misteri Fallback",
        slug: "jejak-misteri-fallback",
        description: "Game misteri untuk uji antrean manual AI Unavailable.",
        publisher_name: null,
        game_mode: "single_player",
        primary_language: "Indonesian",
        genre_ids: [1],
        platform_ids: [1],
        version_number: "1.0.0",
        changelog: null,
        attempt_number: 1,
        status: "ai_unavailable",
        submitted_at: createdAt,
        created_at: createdAt,
        updated_at: createdAt,
        official_age_category: null,
        assets: [],
        content_declaration: null,
        ai_result: {
          id: 302,
          submission_id: 503,
          status: "unavailable",
          recommended_category_id: null,
          recommended_age_code: null,
          overall_confidence: null,
          ai_provider: "fallback",
          ai_model_version: "unavailable",
          uncertainty_notes: "Layanan AI tidak tersedia setelah percobaan ulang otomatis.",
          requires_human_review: true,
          findings: [],
          analyzed_at: null,
          updated_at: createdAt,
        },
        evaluation: null,
        decisions: [],
      },
      {
        id: 504,
        game_id: 504,
        developer_profile_id: 52,
        submitted_by: 52,
        title: "Pendekar Majapahit E2E",
        slug: "pendekar-majapahit-e2e",
        description: "Game aksi sejarah Nusantara versi perdana siap rilis.",
        publisher_name: "Archipelago Pub",
        game_mode: "single_player",
        primary_language: "Indonesian",
        genre_ids: [1, 2],
        platform_ids: [1],
        version_id: 504,
        version_number: "1.0.0",
        update_type: "initial_release",
        changelog: "Rilis resmi v1.0.0 terklasifikasi 13+.",
        is_published_version: true,
        published_at: createdAt,
        release_status: "unreleased",
        release_date: null,
        attempt_number: 1,
        status: "approved",
        submitted_at: createdAt,
        created_at: createdAt,
        updated_at: createdAt,
        official_age_category: {
          id: 4,
          code: "13+",
          name: "13 Tahun Ke Atas",
          min_age: 13,
          description: "Kekerasan fantasi ringan hingga sedang.",
          sort_order: 4,
        },
        assets: [
          {
            id: 921,
            submission_id: 504,
            asset_type: "cover",
            visibility: "private",
            original_filename: "majapahit-cover.png",
            mime_type: "image/png",
            file_size_bytes: 67,
            sort_order: 0,
            stream_url: `http://127.0.0.1:${PORT}/api/v1/assets/921`,
            bytes: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=", "base64"),
          },
          {
            id: 922,
            submission_id: 504,
            asset_type: "screenshot",
            visibility: "private",
            original_filename: "majapahit-shot.png",
            mime_type: "image/png",
            file_size_bytes: 67,
            sort_order: 1,
            stream_url: `http://127.0.0.1:${PORT}/api/v1/assets/922`,
            bytes: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=", "base64"),
          },
        ],
        content_declaration: {
          id: 704,
          submission_id: 504,
          declared_by: 52,
          additional_notes: "Deklarasi resmi v1.0.0.",
          confirmed_accurate: true,
          declared_at: createdAt,
          details: [
            { id: 805, indicator_id: 1, is_present: true, severity: "mild", developer_notes: "Pertarungan klasik." },
            { id: 806, indicator_id: 2, is_present: false, severity: "none", developer_notes: null },
          ],
        },
        ai_result: null,
        evaluation: null,
        decisions: [
          {
            id: 951,
            decision: "approved",
            decision_reason: "Seluruh aset sesuai kategori 13+.",
            ai_agreed: null,
            decided_at: createdAt,
            age_category: { id: 4, code: "13+", name: "13 Tahun Ke Atas", min_age: 13, description: "Kekerasan ringan.", sort_order: 4 },
            decider: { id: 60, full_name: "Nadia Evaluator IGRS", username: "demo_evaluator" },
          },
        ],
      },
      {
        id: 505,
        game_id: 505,
        developer_profile_id: 52,
        submitted_by: 52,
        title: "Legenda Khatulistiwa Revisi",
        slug: "legenda-khatulistiwa-revisi",
        description: "Game petualangan yang membutuhkan perbaikan screenshot.",
        publisher_name: "Archipelago Pub",
        game_mode: "single_player",
        primary_language: "Indonesian",
        genre_ids: [1],
        platform_ids: [1],
        version_id: 505,
        version_number: "1.0.0",
        update_type: "initial_release",
        changelog: "Rilis awal menunggu revisi.",
        is_published_version: false,
        published_at: null,
        release_status: "unreleased",
        release_date: null,
        attempt_number: 1,
        status: "revision_required",
        submitted_at: createdAt,
        created_at: createdAt,
        updated_at: createdAt,
        official_age_category: null,
        assets: [
          {
            id: 923,
            submission_id: 505,
            asset_type: "cover",
            visibility: "private",
            original_filename: "revisi-cover.png",
            mime_type: "image/png",
            file_size_bytes: 67,
            sort_order: 0,
            stream_url: `http://127.0.0.1:${PORT}/api/v1/assets/923`,
            bytes: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=", "base64"),
          },
        ],
        content_declaration: {
          id: 705,
          submission_id: 505,
          declared_by: 52,
          additional_notes: "Versi 1.0.",
          confirmed_accurate: true,
          declared_at: createdAt,
          details: [
            { id: 807, indicator_id: 1, is_present: false, severity: "none", developer_notes: null },
            { id: 808, indicator_id: 2, is_present: false, severity: "none", developer_notes: null },
          ],
        },
        ai_result: null,
        evaluation: null,
        decisions: [
          {
            id: 952,
            decision: "revision_required",
            decision_reason: "Mohon perbaiki screenshot HUD pertarungan.",
            ai_agreed: null,
            decided_at: createdAt,
            age_category: null,
            decider: { id: 60, full_name: "Nadia Evaluator IGRS", username: "demo_evaluator" },
          },
        ],
      },
      {
        id: 506,
        game_id: 506,
        developer_profile_id: 51,
        submitted_by: 51,
        title: "Rimba Edukasi Nusantara",
        slug: "rimba-edukasi-nusantara",
        description: "Permainan edukasi mengenal flora dan fauna Indonesia untuk semua usia.",
        publisher_name: "Garuda Pub",
        game_mode: "single_player",
        primary_language: "Indonesian",
        genre_ids: [2],
        platform_ids: [1, 2],
        version_id: 506,
        version_number: "1.0.0",
        update_type: "initial_release",
        changelog: "Rilis publik perdana SU.",
        is_published_version: true,
        published_at: createdAt,
        release_status: "released",
        release_date: "2026-12-10",
        attempt_number: 1,
        status: "approved",
        submitted_at: createdAt,
        created_at: createdAt,
        updated_at: createdAt,
        official_age_category: {
          id: 1,
          code: "SU",
          name: "Semua Umur",
          min_age: 0,
          description: "Cocok untuk segala usia.",
          sort_order: 1,
        },
        assets: [
          {
            id: 925,
            submission_id: 506,
            asset_type: "cover",
            visibility: "private",
            original_filename: "rimba-cover.png",
            mime_type: "image/png",
            file_size_bytes: 67,
            sort_order: 0,
            stream_url: `http://127.0.0.1:${PORT}/api/v1/assets/925`,
            bytes: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=", "base64"),
          },
        ],
        content_declaration: null,
        ai_result: null,
        evaluation: null,
        decisions: [],
      },
      {
        id: 507,
        game_id: 507,
        developer_profile_id: 51,
        submitted_by: 51,
        title: "Arena Samudra 18",
        slug: "arena-samudra-18",
        description: "Pertarungan kompetitif intens bertema bajak laut dewasa.",
        publisher_name: "Garuda Pub",
        game_mode: "multiplayer",
        primary_language: "Indonesian",
        genre_ids: [1],
        platform_ids: [1],
        version_id: 507,
        version_number: "1.2.0",
        update_type: "content_update",
        changelog: "Pembaruan arena 18+.",
        is_published_version: true,
        published_at: createdAt,
        release_status: "released",
        release_date: "2026-12-12",
        attempt_number: 1,
        status: "approved",
        submitted_at: createdAt,
        created_at: createdAt,
        updated_at: createdAt,
        official_age_category: {
          id: 6,
          code: "18+",
          name: "Usia 18+ Tahun",
          min_age: 18,
          description: "Konten dewasa.",
          sort_order: 6,
        },
        assets: [
          {
            id: 926,
            submission_id: 507,
            asset_type: "cover",
            visibility: "private",
            original_filename: "arena-cover.png",
            mime_type: "image/png",
            file_size_bytes: 67,
            sort_order: 0,
            stream_url: `http://127.0.0.1:${PORT}/api/v1/assets/926`,
            bytes: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=", "base64"),
          },
          {
            id: 927,
            submission_id: 507,
            asset_type: "screenshot",
            visibility: "private",
            original_filename: "arena-shot-1.png",
            mime_type: "image/png",
            file_size_bytes: 67,
            sort_order: 1,
            stream_url: `http://127.0.0.1:${PORT}/api/v1/assets/927`,
            bytes: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=", "base64"),
          },
          {
            id: 928,
            submission_id: 507,
            asset_type: "screenshot",
            visibility: "private",
            original_filename: "arena-shot-2.png",
            mime_type: "image/png",
            file_size_bytes: 67,
            sort_order: 2,
            stream_url: `http://127.0.0.1:${PORT}/api/v1/assets/928`,
            bytes: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=", "base64"),
          },
        ],
        content_declaration: null,
        ai_result: null,
        evaluation: {
          evaluator_id: 60,
          details: [
            {
              is_present: true,
              severity: "strong",
              indicator: {
                id: 1,
                code: "VIOLENCE",
                name: "Kekerasan",
                description: "Adegan pertarungan intens dengan efek luka.",
                sort_order: 1,
              },
            },
          ],
        },
        decisions: [],
      },
    ],
    nextCommunityRatingId: 100,
    communityRatings: [
      {
        id: 1,
        game_id: 507,
        user_id: 2,
        gameplay_rating: 4,
        visuals_rating: 4,
        audio_rating: 4,
        story_rating: 4,
        value_rating: 4,
        overall_rating: 4,
        review_title: "Kompetitif dan Rapi",
        review_body: "Arena lautnya seru dimainkan bersama teman.",
        reviewer: {
          id: 2,
          full_name: "Pemain Veteran",
          username: "veteran_id",
          profile_picture: null,
        },
        deleted_at: null,
        created_at: createdAt,
        updated_at: createdAt,
      },
    ],
    nextSubmissionId: 600,
    nextAssetId: 1000,
    nextFeedbackId: 901,
    nextReportId: 951,
    contentFeedbacks: [],
    communityReports: [],
    notifications: [
      {
        id: 9001,
        user_id: 52,
        event_type: "decision_revision_required",
        title: "Pengajuan Memerlukan Revisi — Legenda Khatulistiwa Revisi",
        body: "Evaluator meminta perbaikan screenshot HUD pertarungan sebelum klasifikasi terbit.",
        action_url: "/developer/submissions/505",
        metadata: { submission_id: 505 },
        read_at: null,
        created_at: createdAt,
      },
      {
        id: 9002,
        user_id: 52,
        event_type: "ai_analysis_completed",
        title: "Pra-Analisis AI Selesai — Pendekar Majapahit E2E",
        body: "Rekomendasi awal AI telah tersedia di Submission Tracker.",
        action_url: "/developer/submissions/504",
        metadata: { submission_id: 504 },
        read_at: null,
        created_at: createdAt,
      },
    ],
    nextAuditLogId: 900,
    nextIndicatorId: 10,
    auditLogs: [
      {
        id: 801,
        actor_id: 99,
        actor_type: "human",
        actor_email: "admin@example.com",
        actor_role: "admin",
        actor: { id: 99, full_name: "Sari Admin", username: "sari_admin" },
        action: "admin.category_updated",
        auditable_type: "ClassificationCategory",
        auditable_id: 4,
        old_values: { description: "Deskripsi lama" },
        new_values: { description: "Kekerasan fantasi ringan hingga sedang." },
        ip_address: "127.0.0.1",
        user_agent: "Mozilla/5.0",
        created_at: "2026-12-14T11:30:00Z",
      },
      {
        id: 802,
        actor_id: 99,
        actor_type: "human",
        actor_email: "admin@example.com",
        actor_role: "admin",
        actor: { id: 99, full_name: "Sari Admin", username: "sari_admin" },
        action: "admin.user_archived",
        auditable_type: "User",
        auditable_id: 77,
        old_values: { deleted_at: null },
        new_values: { deleted_at: createdAt },
        ip_address: "127.0.0.1",
        user_agent: "Mozilla/5.0",
        created_at: "2026-12-14T12:00:00Z",
      },
    ],
    tokens: new Map(),
    nextId: 2,
    nextProfileId: 2,
    tokenSeq: 1,
  };
}

let state = createInitialState();

function summarizeDeveloperProfile(profile) {
  if (!profile || profile.deleted_at) {
    return null;
  }
  return {
    id: profile.id,
    studio_name: profile.studio_name,
    verification_status: profile.verification_status,
    verified_at: profile.verified_at,
  };
}

function serializeDeveloperProfile(profile, isAdminContext) {
  const base = {
    id: profile.id,
    user_id: profile.user_id,
    studio_name: profile.studio_name,
    country: profile.country,
    website_url: profile.website_url,
    contact_email: profile.contact_email,
    contact_phone: profile.contact_phone,
    supporting_document_note: profile.supporting_document_note,
    verification_status: profile.verification_status,
    verified_at: profile.verified_at,
    rejection_reason: profile.rejection_reason,
    created_at: profile.created_at,
    updated_at: profile.updated_at,
  };

  if (!isAdminContext) {
    return base;
  }

  const owner = state.users.find((u) => u.id === profile.user_id) || null;
  const verifier = profile.verified_by
    ? state.users.find((u) => u.id === profile.verified_by) || null
    : null;

  return {
    ...base,
    verified_by: profile.verified_by,
    user: owner
      ? {
          id: owner.id,
          full_name: owner.full_name,
          username: owner.username,
          email: owner.email,
          account_status: owner.account_status,
        }
      : null,
    verifier: verifier
      ? {
          id: verifier.id,
          full_name: verifier.full_name,
          username: verifier.username,
        }
      : null,
  };
}

function sanitizeUser(user) {
  const ownProfile =
    state.developerProfiles.find((p) => p.user_id === user.id && !p.deleted_at) ||
    null;
  return {
    id: user.id,
    full_name: user.full_name,
    username: user.username,
    email: user.email,
    profile_picture: user.profile_picture,
    account_status: user.account_status,
    email_verified_at: user.email_verified_at,
    roles: user.roles,
    developer_profile: summarizeDeveloperProfile(ownProfile),
    created_at: user.created_at,
  };
}

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
  });
}

function readRawBuffer(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks)));
  });
}

function serializeSubmission(sub) {
  return {
    id: sub.id,
    game_version_id: sub.version_id ?? sub.game_id,
    parent_submission_id: sub.parent_submission_id ?? null,
    submitted_by: sub.submitted_by,
    attempt_number: sub.attempt_number,
    status: sub.status,
    submitted_at: sub.submitted_at,
    created_at: sub.created_at,
    updated_at: sub.updated_at,
    game_version: {
      id: sub.version_id ?? sub.game_id,
      game_id: sub.game_id,
      version_number: sub.version_number,
      update_type: sub.update_type ?? "initial_release",
      changelog: sub.changelog,
      is_published_version: Boolean(sub.is_published_version),
      published_at: sub.published_at ?? null,
      game: {
        id: sub.game_id,
        developer_profile_id: sub.developer_profile_id,
        title: sub.title,
        slug: sub.slug,
        description: sub.description,
        publisher_name: sub.publisher_name,
        game_mode: sub.game_mode,
        primary_language: sub.primary_language,
        release_status: sub.release_status ?? "unreleased",
        release_date: sub.release_date ?? null,
        official_age_category: sub.official_age_category ?? null,
        developer_profile: (() => {
          const studio = state.developerProfiles.find((p) => p.id === sub.developer_profile_id);
          return studio
            ? {
                id: studio.id,
                studio_name: studio.studio_name,
                country: studio.country,
                verification_status: studio.verification_status,
                deleted_at: studio.deleted_at,
              }
            : null;
        })(),
        genres: state.genres.filter((g) => sub.genre_ids.includes(g.id)),
        platforms: state.platforms.filter((p) => sub.platform_ids.includes(p.id)),
      },
    },
    assets: sub.assets.map((a) => ({
      id: a.id,
      submission_id: a.submission_id,
      asset_type: a.asset_type,
      visibility: a.visibility,
      original_filename: a.original_filename,
      mime_type: a.mime_type,
      file_size_bytes: a.file_size_bytes,
      sort_order: a.sort_order,
      stream_url: a.stream_url,
    })),
    content_declaration: sub.content_declaration,
    ai_result: sub.ai_result ?? null,
    evaluation: sub.evaluation ?? null,
  };
}

function resolveBearerUser(req) {
  const auth = req.headers.authorization || "";
  if (!auth.startsWith("Bearer ")) {
    return null;
  }
  const token = auth.slice(7);
  const userId = state.tokens.get(token);
  if (!userId) {
    return null;
  }
  return state.users.find((u) => u.id === userId) || null;
}

function hasRole(user, slug) {
  return (user.roles || []).some(
    (role) => String(role.slug || "").toLowerCase() === slug,
  );
}

function requireActiveVerified(res, user) {
  if (!user) {
    sendJson(res, 401, { message: "Unauthenticated.", code: "UNAUTHENTICATED" });
    return false;
  }
  if (user.account_status === "suspended") {
    sendJson(res, 403, {
      message: "Your account has been suspended.",
      code: "ACCOUNT_SUSPENDED",
    });
    return false;
  }
  if (!user.email_verified_at) {
    sendJson(res, 403, {
      message: "Your email address is not verified.",
      code: "EMAIL_NOT_VERIFIED",
    });
    return false;
  }
  return true;
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url || "/", `http://127.0.0.1:${PORT}`);
  const pathname = reqUrl.pathname;

  if (req.method === "GET" && pathname === "/api/v1/health") {
    return sendJson(res, 200, { status: "ok", service: "mock-laravel" });
  }

  if (req.method === "POST" && pathname === "/__test/reset") {
    state = createInitialState();
    return sendJson(res, 200, { reset: true, verify_hash: VALID_HASH });
  }

  if (req.method === "POST" && pathname === "/api/v1/auth/register") {
    const body = await readBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const username = String(body.username || "").trim();

    if (state.users.some((u) => u.email === email)) {
      return sendJson(res, 422, {
        message: "The email has already been taken.",
        errors: { email: ["The email has already been taken."] },
      });
    }

    const user = {
      id: state.nextId++,
      full_name: String(body.full_name || ""),
      username,
      email,
      password: String(body.password || ""),
      profile_picture: null,
      account_status: "active",
      email_verified_at: null,
      roles: [{ id: 1, slug: "player", name: "Player" }],
      created_at: new Date().toISOString(),
    };
    state.users.push(user);

    return sendJson(res, 201, {
      message: "Registration successful. Please verify your email address.",
      data: { user: sanitizeUser(user) },
    });
  }

  const verifyMatch = pathname.match(
    /^\/api\/v1\/auth\/verify-email\/(\d+)\/([a-f0-9]+)$/i,
  );
  if (req.method === "GET" && verifyMatch) {
    const userId = Number(verifyMatch[1]);
    const hash = verifyMatch[2];
    const expires = reqUrl.searchParams.get("expires");
    const signature = reqUrl.searchParams.get("signature");

    if (!expires || !signature || hash !== VALID_HASH) {
      return sendJson(res, 403, {
        message: "Invalid signature.",
        code: "INVALID_VERIFICATION_HASH",
      });
    }

    const user = state.users.find((u) => u.id === userId);
    if (!user) {
      return sendJson(res, 404, { message: "User not found." });
    }

    user.email_verified_at = new Date().toISOString();
    return sendJson(res, 200, {
      message: "Email address verified successfully.",
      data: { verified: true },
    });
  }

  if (
    req.method === "POST" &&
    (pathname === "/api/v1/auth/email/verification-notification" ||
      pathname === "/api/v1/auth/forgot-password")
  ) {
    return sendJson(res, 200, {
      message: "If your account qualifies, instructions have been sent.",
    });
  }

  if (req.method === "POST" && pathname === "/api/v1/auth/reset-password") {
    const body = await readBody(req);
    if (body.token === "invalid-token") {
      return sendJson(res, 422, {
        message: "This password reset token is invalid.",
        errors: { token: ["This password reset token is invalid."] },
      });
    }
    return sendJson(res, 200, {
      message: "Your password has been reset successfully.",
    });
  }

  if (req.method === "POST" && pathname === "/api/v1/auth/login") {
    const body = await readBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const user = state.users.find((u) => u.email === email);

    if (!user || user.password !== body.password) {
      return sendJson(res, 401, {
        message: "Invalid email or password.",
        code: "INVALID_CREDENTIALS",
      });
    }

    if (user.account_status === "suspended") {
      return sendJson(res, 403, {
        message: "Your account has been suspended.",
        code: "ACCOUNT_SUSPENDED",
      });
    }

    if (!user.email_verified_at) {
      return sendJson(res, 403, {
        message: "Please verify your email address before logging in.",
        code: "EMAIL_NOT_VERIFIED",
      });
    }

    const token = `mock-token-${state.tokenSeq++}`;
    state.tokens.set(token, user.id);

    return sendJson(res, 200, {
      message: "Login successful.",
      data: {
        token,
        token_type: "Bearer",
        user: sanitizeUser(user),
      },
    });
  }

  if (req.method === "GET" && pathname === "/api/v1/auth/me") {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) {
      return;
    }
    return sendJson(res, 200, {
      message: "Authenticated user retrieved.",
      data: sanitizeUser(user),
    });
  }

  if (req.method === "POST" && pathname === "/api/v1/auth/logout") {
    const auth = req.headers.authorization || "";
    if (auth.startsWith("Bearer ")) {
      state.tokens.delete(auth.slice(7));
    }
    return sendJson(res, 200, { message: "Logged out successfully." });
  }

  if (req.method === "PATCH" && pathname === "/api/v1/profile") {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) {
      return;
    }
    const body = await readBody(req);
    user.full_name = String(body.full_name || user.full_name);
    if (Object.prototype.hasOwnProperty.call(body, "profile_picture")) {
      user.profile_picture = body.profile_picture;
    }
    return sendJson(res, 200, {
      message: "Profile updated successfully.",
      data: sanitizeUser(user),
    });
  }

  if (req.method === "PUT" && pathname === "/api/v1/profile/password") {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) {
      return;
    }
    const body = await readBody(req);
    if (body.current_password !== user.password) {
      return sendJson(res, 422, {
        message: "The current password is incorrect.",
        errors: { current_password: ["The current password is incorrect."] },
      });
    }
    user.password = String(body.password || user.password);
    return sendJson(res, 200, { message: "Password updated successfully." });
  }

  // Developer Profile self-service endpoints
  if (pathname === "/api/v1/developer/profile") {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) {
      return;
    }

    const existing = state.developerProfiles.find((p) => p.user_id === user.id);

    if (req.method === "GET") {
      if (!existing) {
        return sendJson(res, 404, {
          message: "Developer profile has not been registered yet.",
          code: "DEVELOPER_PROFILE_NOT_FOUND",
        });
      }
      if (existing.deleted_at) {
        return sendJson(res, 409, {
          message:
            "This developer profile has been archived. Contact an administrator to restore it.",
          code: "DEVELOPER_PROFILE_ARCHIVED",
        });
      }
      return sendJson(res, 200, {
        message: "Developer profile retrieved successfully.",
        data: serializeDeveloperProfile(existing, false),
      });
    }

    if (req.method === "POST") {
      if (existing) {
        return sendJson(res, 409, {
          message: "A developer profile already exists for this account.",
          code: "DEVELOPER_PROFILE_ALREADY_EXISTS",
        });
      }

      const body = await readBody(req);
      const studioName = String(body.studio_name || "").trim();
      const country = String(body.country || "").trim();
      const contactEmail = String(body.contact_email || "")
        .trim()
        .toLowerCase();

      if (studioName.length < 2 || country.length < 2 || !contactEmail.includes("@")) {
        return sendJson(res, 422, {
          message: "Validation failed.",
          errors: { studio_name: ["Invalid developer profile data."] },
        });
      }

      const now = new Date().toISOString();
      const created = {
        id: state.nextProfileId++,
        user_id: user.id,
        studio_name: studioName,
        country,
        website_url: body.website_url ? String(body.website_url).trim() : null,
        contact_email: contactEmail,
        contact_phone: body.contact_phone
          ? String(body.contact_phone).trim()
          : null,
        supporting_document_note: body.supporting_document_note
          ? String(body.supporting_document_note).trim()
          : null,
        verification_status: "pending",
        verified_by: null,
        verified_at: null,
        rejection_reason: null,
        deleted_at: null,
        created_at: now,
        updated_at: now,
      };
      state.developerProfiles.push(created);

      return sendJson(res, 201, {
        message:
          "Developer profile registered successfully and awaits administrator verification.",
        data: serializeDeveloperProfile(created, false),
      });
    }

    if (req.method === "PATCH") {
      if (!existing) {
        return sendJson(res, 404, {
          message: "Developer profile has not been registered yet.",
          code: "DEVELOPER_PROFILE_NOT_FOUND",
        });
      }
      if (existing.deleted_at) {
        return sendJson(res, 409, {
          message:
            "This developer profile has been archived. Contact an administrator to restore it.",
          code: "DEVELOPER_PROFILE_ARCHIVED",
        });
      }
      if (existing.verification_status === "pending") {
        return sendJson(res, 409, {
          message:
            "Developer profile cannot be modified while verification is pending.",
          code: "DEVELOPER_PROFILE_LOCKED",
        });
      }

      const body = await readBody(req);
      const now = new Date().toISOString();

      if (existing.verification_status === "verified") {
        const immutableErrors = {};
        if (
          Object.prototype.hasOwnProperty.call(body, "studio_name") &&
          body.studio_name !== existing.studio_name
        ) {
          immutableErrors.studio_name = [
            "Verified studio studio_name cannot be modified.",
          ];
        }
        if (
          Object.prototype.hasOwnProperty.call(body, "country") &&
          body.country !== existing.country
        ) {
          immutableErrors.country = [
            "Verified studio country cannot be modified.",
          ];
        }
        if (Object.keys(immutableErrors).length > 0) {
          return sendJson(res, 422, {
            message: "Verified identity fields cannot be changed.",
            errors: immutableErrors,
          });
        }
      } else {
        // Rejected -> resubmit to pending
        if (Object.prototype.hasOwnProperty.call(body, "studio_name")) {
          existing.studio_name = String(body.studio_name || "").trim();
        }
        if (Object.prototype.hasOwnProperty.call(body, "country")) {
          existing.country = String(body.country || "").trim();
        }
        existing.verification_status = "pending";
        existing.rejection_reason = null;
        existing.verified_by = null;
        existing.verified_at = null;
      }

      if (Object.prototype.hasOwnProperty.call(body, "website_url")) {
        existing.website_url = body.website_url || null;
      }
      if (Object.prototype.hasOwnProperty.call(body, "contact_email")) {
        existing.contact_email = String(body.contact_email || "")
          .trim()
          .toLowerCase();
      }
      if (Object.prototype.hasOwnProperty.call(body, "contact_phone")) {
        existing.contact_phone = body.contact_phone || null;
      }
      if (Object.prototype.hasOwnProperty.call(body, "supporting_document_note")) {
        existing.supporting_document_note = body.supporting_document_note || null;
      }
      existing.updated_at = now;

      return sendJson(res, 200, {
        message: "Developer profile updated successfully.",
        data: serializeDeveloperProfile(existing, false),
      });
    }
  }

  // Admin Developer Verification endpoints
  if (req.method === "GET" && pathname === "/api/v1/admin/developers") {
    const actor = resolveBearerUser(req);
    if (!requireActiveVerified(res, actor)) {
      return;
    }
    if (!hasRole(actor, "admin")) {
      return sendJson(res, 403, {
        message: "You do not have permission to perform this action.",
        code: "FORBIDDEN_ROLE",
      });
    }

    const rawStatus = (reqUrl.searchParams.get("verification_status") || "pending")
      .trim()
      .toLowerCase();
    const search = (reqUrl.searchParams.get("search") || "").trim().toLowerCase();
    const perPage = Math.min(
      Math.max(Number(reqUrl.searchParams.get("per_page") || 15), 1),
      100,
    );
    const page = Math.max(Number(reqUrl.searchParams.get("page") || 1), 1);

    let items = state.developerProfiles.filter((p) => !p.deleted_at);
    if (rawStatus !== "all") {
      items = items.filter((p) => p.verification_status === rawStatus);
    }
    if (search) {
      items = items.filter((p) => {
        const owner = state.users.find((u) => u.id === p.user_id);
        return (
          p.studio_name.toLowerCase().includes(search) ||
          p.contact_email.toLowerCase().includes(search) ||
          (owner &&
            (owner.full_name.toLowerCase().includes(search) ||
              owner.username.toLowerCase().includes(search) ||
              owner.email.toLowerCase().includes(search)))
        );
      });
    }

    items.sort((a, b) => a.id - b.id);
    const total = items.length;
    const lastPage = Math.max(1, Math.ceil(total / perPage));
    const offset = (page - 1) * perPage;
    const slice = items.slice(offset, offset + perPage);

    return sendJson(res, 200, {
      data: slice.map((item) => serializeDeveloperProfile(item, true)),
      links: { first: null, last: null, prev: null, next: null },
      meta: {
        current_page: page,
        from: slice.length > 0 ? offset + 1 : null,
        last_page: lastPage,
        links: [],
        path: "http://127.0.0.1:4010/api/v1/admin/developers",
        per_page: perPage,
        to: slice.length > 0 ? offset + slice.length : null,
        total,
      },
    });
  }

  const adminVerifyMatch = pathname.match(
    /^\/api\/v1\/admin\/developers\/(\d+)\/verification$/,
  );
  if (req.method === "PATCH" && adminVerifyMatch) {
    const actor = resolveBearerUser(req);
    if (!requireActiveVerified(res, actor)) {
      return;
    }
    if (!hasRole(actor, "admin")) {
      return sendJson(res, 403, {
        message: "You do not have permission to perform this action.",
        code: "FORBIDDEN_ROLE",
      });
    }

    const profileId = Number(adminVerifyMatch[1]);
    const target = state.developerProfiles.find(
      (p) => p.id === profileId && !p.deleted_at,
    );
    if (!target) {
      return sendJson(res, 404, { message: "Developer profile not found." });
    }
    if (target.user_id === actor.id) {
      return sendJson(res, 403, {
        message:
          "Administrators cannot verify or reject their own developer profile.",
        code: "SELF_VERIFICATION_FORBIDDEN",
      });
    }
    if (target.verification_status !== "pending") {
      return sendJson(res, 409, {
        message: "Only pending developer profiles can be verified or rejected.",
        code: "INVALID_VERIFICATION_TRANSITION",
      });
    }

    const targetOwner = state.users.find((u) => u.id === target.user_id);
    if (!targetOwner) {
      return sendJson(res, 409, {
        message: "Target developer account is unavailable.",
        code: "TARGET_USER_NOT_FOUND",
      });
    }
    if (targetOwner.account_status === "suspended") {
      return sendJson(res, 409, {
        message: "Cannot approve a developer profile belonging to a suspended account.",
        code: "TARGET_USER_SUSPENDED",
      });
    }

    const body = await readBody(req);
    const nextStatus = String(body.verification_status || "").toLowerCase();
    const now = new Date().toISOString();

    if (nextStatus === "verified") {
      target.verification_status = "verified";
      target.verified_by = actor.id;
      target.verified_at = now;
      target.rejection_reason = null;
      target.updated_at = now;

      if (!hasRole(targetOwner, "developer")) {
        targetOwner.roles.push({
          id: 2,
          slug: "developer",
          name: "Developer",
        });
      }
    } else if (nextStatus === "rejected") {
      const reason = String(body.rejection_reason || "").trim();
      if (reason.length < 10) {
        return sendJson(res, 422, {
          message: "Rejection reason must be at least 10 characters.",
          errors: {
            rejection_reason: [
              "Rejection reason must be at least 10 characters when rejecting a studio.",
            ],
          },
        });
      }
      target.verification_status = "rejected";
      target.verified_by = actor.id;
      target.verified_at = null;
      target.rejection_reason = reason;
      target.updated_at = now;
    } else {
      return sendJson(res, 422, {
        message: "Verification status must be verified or rejected.",
        errors: {
          verification_status: [
            "Verification status must be either verified or rejected.",
          ],
        },
      });
    }

    return sendJson(res, 200, {
      message: "Developer verification decision recorded successfully.",
      data: serializeDeveloperProfile(target, true),
    });
  }

  if (req.method === "GET" && pathname === "/api/v1/developer/taxonomies") {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    return sendJson(res, 200, {
      message: "Developer taxonomies retrieved successfully.",
      data: {
        genres: state.genres,
        platforms: state.platforms,
        classification_indicators: state.classificationIndicators,
      },
    });
  }

  if (req.method === "GET" && pathname === "/api/v1/developer/games") {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    const profile = state.developerProfiles.find(
      (p) => p.user_id === user.id && !p.deleted_at,
    );
    const statusFilter = reqUrl.searchParams.get("status");
    const ownedAll = profile
      ? state.submissions.filter((s) => s.developer_profile_id === profile.id)
      : [];
    const latestByGame = new Map();
    for (const sub of ownedAll) {
      const existing = latestByGame.get(sub.game_id);
      if (!existing || sub.id > existing.id) {
        latestByGame.set(sub.game_id, sub);
      }
    }
    const owned = Array.from(latestByGame.values()).filter(
      (s) => !statusFilter || s.status === statusFilter,
    );
    const data = owned.map((sub) => ({
      id: sub.game_id,
      developer_profile_id: sub.developer_profile_id,
      title: sub.title,
      slug: sub.slug,
      description: sub.description,
      publisher_name: sub.publisher_name,
      game_mode: sub.game_mode,
      primary_language: sub.primary_language,
      release_status: sub.release_status ?? "unreleased",
      release_date: sub.release_date ?? null,
      official_age_category: sub.official_age_category ?? null,
      genres: state.genres.filter((g) => sub.genre_ids.includes(g.id)),
      platforms: state.platforms.filter((p) => sub.platform_ids.includes(p.id)),
      latest_submission: {
        id: sub.id,
        game_version_id: sub.version_id ?? sub.game_id,
        version_number: sub.version_number,
        attempt_number: sub.attempt_number,
        status: sub.status,
        assets_count: sub.assets.length,
        submitted_at: sub.submitted_at,
        created_at: sub.created_at,
        updated_at: sub.updated_at,
      },
    }));
    return sendJson(res, 200, {
      data,
      links: { first: null, last: null, prev: null, next: null },
      meta: { current_page: 1, last_page: 1, per_page: 15, total: data.length },
    });
  }

  const devGameDetailMatch = pathname.match(/^\/api\/v1\/developer\/games\/(\d+)$/);
  if (req.method === "GET" && devGameDetailMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    const gameId = Number(devGameDetailMatch[1]);
    const gameSubs = state.submissions.filter((s) => s.game_id === gameId);
    if (gameSubs.length === 0) return sendJson(res, 404, { message: "Game not found." });
    const profile = state.developerProfiles.find((p) => p.user_id === user.id && !p.deleted_at);
    if (!profile || gameSubs[0].developer_profile_id !== profile.id) {
      return sendJson(res, 403, { message: "Forbidden.", code: "GAME_ACCESS_FORBIDDEN" });
    }
    const base = gameSubs[0];
    const versionsMap = new Map();
    for (const s of [...gameSubs].sort((a, b) => b.id - a.id)) {
      const vid = s.version_id ?? s.game_id;
      if (!versionsMap.has(vid)) {
        versionsMap.set(vid, {
          id: vid,
          game_id: gameId,
          version_number: s.version_number,
          update_type: s.update_type ?? "initial_release",
          changelog: s.changelog,
          is_published_version: Boolean(s.is_published_version),
          published_at: s.published_at ?? null,
          created_at: s.created_at,
          submissions: [],
        });
      }
      versionsMap.get(vid).submissions.push({
        id: s.id,
        game_version_id: vid,
        parent_submission_id: s.parent_submission_id ?? null,
        attempt_number: s.attempt_number,
        status: s.status,
        assets_count: s.assets.length,
        submitted_at: s.submitted_at,
        created_at: s.created_at,
        updated_at: s.updated_at,
        ai_result: s.ai_result ?? null,
        assigned_evaluator: s.evaluation?.evaluator ?? null,
        rating_decisions: s.decisions ?? [],
      });
    }
    return sendJson(res, 200, {
      data: {
        id: gameId,
        developer_profile_id: base.developer_profile_id,
        title: base.title,
        slug: base.slug,
        description: base.description,
        publisher_name: base.publisher_name,
        game_mode: base.game_mode,
        primary_language: base.primary_language,
        release_status: base.release_status ?? "unreleased",
        release_date: base.release_date ?? null,
        official_age_category: base.official_age_category ?? null,
        genres: state.genres.filter((g) => base.genre_ids.includes(g.id)),
        platforms: state.platforms.filter((p) => base.platform_ids.includes(p.id)),
        versions: Array.from(versionsMap.values()),
        created_at: base.created_at,
        updated_at: base.updated_at,
      },
    });
  }

  const devVersionsMatch = pathname.match(/^\/api\/v1\/developer\/games\/(\d+)\/versions$/);
  if (req.method === "POST" && devVersionsMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    const gameId = Number(devVersionsMatch[1]);
    const gameSubs = state.submissions.filter((s) => s.game_id === gameId);
    if (gameSubs.length === 0) return sendJson(res, 404, { message: "Game not found." });
    const profile = state.developerProfiles.find((p) => p.user_id === user.id && !p.deleted_at);
    if (!profile || gameSubs[0].developer_profile_id !== profile.id || profile.verification_status !== "verified") {
      return sendJson(res, 403, { message: "Forbidden.", code: "DEVELOPER_NOT_VERIFIED" });
    }
    if (gameSubs.some((s) => !["approved", "rejected"].includes(s.status))) {
      return sendJson(res, 409, { message: "Active submission in progress.", code: "ACTIVE_SUBMISSION_IN_PROGRESS" });
    }
    const body = await readBody(req);
    const base = gameSubs[0];
    const newSubId = state.nextSubmissionId++;
    const newVersionId = newSubId;
    const cloneSource = body.clone_latest_assets === false ? null : gameSubs[gameSubs.length - 1];
    const clonedAssets = cloneSource
      ? cloneSource.assets.map((a) => {
          const aid = state.nextAssetId++;
          return {
            ...a,
            id: aid,
            submission_id: newSubId,
            stream_url: `http://127.0.0.1:${PORT}/api/v1/assets/${aid}`,
          };
        })
      : [];
    const now = new Date().toISOString();
    const newSub = {
      ...base,
      id: newSubId,
      version_id: newVersionId,
      parent_submission_id: null,
      version_number: String(body.version_number),
      update_type: String(body.update_type),
      changelog: String(body.changelog),
      is_published_version: false,
      published_at: null,
      attempt_number: 1,
      status: "draft",
      submitted_at: null,
      created_at: now,
      updated_at: now,
      assets: clonedAssets,
      content_declaration: cloneSource?.content_declaration
        ? {
            ...cloneSource.content_declaration,
            id: newSubId + 700,
            submission_id: newSubId,
            declared_by: user.id,
            confirmed_accurate: false,
            declared_at: null,
          }
        : null,
      ai_result: null,
      evaluation: null,
      decisions: [],
    };
    state.submissions.unshift(newSub);
    return sendJson(res, 201, {
      message: "New version draft created.",
      data: serializeSubmission(newSub),
    });
  }

  const devReleaseMatch = pathname.match(/^\/api\/v1\/developer\/games\/(\d+)\/release-status$/);
  if (req.method === "PATCH" && devReleaseMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    const gameId = Number(devReleaseMatch[1]);
    const gameSubs = state.submissions.filter((s) => s.game_id === gameId);
    if (gameSubs.length === 0) return sendJson(res, 404, { message: "Game not found." });
    const profile = state.developerProfiles.find((p) => p.user_id === user.id && !p.deleted_at);
    if (!profile || gameSubs[0].developer_profile_id !== profile.id || profile.verification_status !== "verified") {
      return sendJson(res, 403, { message: "Forbidden.", code: "DEVELOPER_NOT_VERIFIED" });
    }
    if (!gameSubs[0].official_age_category) {
      return sendJson(res, 409, { message: "Game not classified.", code: "GAME_NOT_CLASSIFIED" });
    }
    const body = await readBody(req);
    const nextStatus = String(body.release_status || "unreleased");
    const nextDate = body.release_date !== undefined
      ? body.release_date
      : nextStatus === "released"
        ? (gameSubs[0].release_date ?? "2026-12-14")
        : gameSubs[0].release_date ?? null;
    for (const s of gameSubs) {
      s.release_status = nextStatus;
      s.release_date = nextDate;
    }
    return sendJson(res, 200, {
      message: "Release status updated.",
      data: {
        id: gameId,
        developer_profile_id: gameSubs[0].developer_profile_id,
        title: gameSubs[0].title,
        slug: gameSubs[0].slug,
        description: gameSubs[0].description,
        publisher_name: gameSubs[0].publisher_name,
        game_mode: gameSubs[0].game_mode,
        primary_language: gameSubs[0].primary_language,
        release_status: nextStatus,
        release_date: nextDate,
        official_age_category: gameSubs[0].official_age_category,
      },
    });
  }

  const devRevisionMatch = pathname.match(/^\/api\/v1\/developer\/submissions\/(\d+)\/revisions$/);
  if (req.method === "POST" && devRevisionMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    const parentSub = state.submissions.find((s) => s.id === Number(devRevisionMatch[1]));
    if (!parentSub) return sendJson(res, 404, { message: "Not found." });
    const profile = state.developerProfiles.find((p) => p.user_id === user.id && !p.deleted_at);
    if (!profile || parentSub.developer_profile_id !== profile.id || profile.verification_status !== "verified") {
      return sendJson(res, 403, { message: "Forbidden.", code: "DEVELOPER_NOT_VERIFIED" });
    }
    if (parentSub.status !== "revision_required") {
      return sendJson(res, 409, { message: "Invalid status.", code: "INVALID_STATUS_TRANSITION" });
    }
    const newSubId = state.nextSubmissionId++;
    const clonedAssets = parentSub.assets.map((a) => {
      const aid = state.nextAssetId++;
      return {
        ...a,
        id: aid,
        submission_id: newSubId,
        stream_url: `http://127.0.0.1:${PORT}/api/v1/assets/${aid}`,
      };
    });
    const now = new Date().toISOString();
    const childSub = {
      ...parentSub,
      id: newSubId,
      parent_submission_id: parentSub.id,
      attempt_number: parentSub.attempt_number + 1,
      status: "draft",
      submitted_at: null,
      created_at: now,
      updated_at: now,
      assets: clonedAssets,
      content_declaration: parentSub.content_declaration
        ? {
            ...parentSub.content_declaration,
            id: newSubId + 700,
            submission_id: newSubId,
            declared_by: user.id,
            confirmed_accurate: false,
            declared_at: null,
          }
        : null,
      ai_result: null,
      evaluation: null,
      decisions: [],
    };
    state.submissions.unshift(childSub);
    return sendJson(res, 201, {
      message: "Revision draft created.",
      data: serializeSubmission(childSub),
    });
  }

  if (req.method === "POST" && pathname === "/api/v1/developer/games") {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    const profile = state.developerProfiles.find(
      (p) => p.user_id === user.id && !p.deleted_at,
    );
    if (!profile) {
      return sendJson(res, 403, {
        message: "Developer studio profile required.",
        code: "DEVELOPER_PROFILE_REQUIRED",
      });
    }
    const body = await readBody(req);
    const now = new Date().toISOString();
    const id = state.nextSubmissionId++;
    const sub = {
      id,
      game_id: id,
      developer_profile_id: profile.id,
      submitted_by: user.id,
      title: String(body.title || "Draft Game"),
      slug: `game-${id}`,
      description: String(body.description || ""),
      publisher_name: body.publisher_name || null,
      game_mode: body.game_mode || "single_player",
      primary_language: body.primary_language || "Indonesian",
      genre_ids: Array.isArray(body.genre_ids) ? body.genre_ids : [1],
      platform_ids: Array.isArray(body.platform_ids) ? body.platform_ids : [1],
      version_number: body.version_number || "1.0.0",
      changelog: body.changelog || null,
      attempt_number: 1,
      status: "draft",
      submitted_at: null,
      created_at: now,
      updated_at: now,
      assets: [],
      content_declaration: null,
    };
    state.submissions.unshift(sub);
    return sendJson(res, 201, {
      message: "Game draft created successfully.",
      data: serializeSubmission(sub),
    });
  }

  const subMatch = pathname.match(/^\/api\/v1\/developer\/submissions\/(\d+)$/);
  if (subMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    const subId = Number(subMatch[1]);
    const subIndex = state.submissions.findIndex((s) => s.id === subId);
    if (subIndex === -1) {
      return sendJson(res, 404, { message: "Submission not found." });
    }
    const sub = state.submissions[subIndex];
    const profile = state.developerProfiles.find(
      (p) => p.user_id === user.id && !p.deleted_at,
    );
    if (!profile || sub.developer_profile_id !== profile.id) {
      return sendJson(res, 403, {
        message: "Forbidden.",
        code: "SUBMISSION_ACCESS_FORBIDDEN",
      });
    }
    if (req.method === "GET") {
      return sendJson(res, 200, {
        message: "OK",
        data: serializeSubmission(sub),
      });
    }
    if (req.method === "PATCH") {
      if (sub.status !== "draft") {
        return sendJson(res, 409, {
          message: "Only draft submissions may be modified.",
          code: "SUBMISSION_LOCKED",
        });
      }
      const body = await readBody(req);
      if (body.title !== undefined) sub.title = String(body.title);
      if (body.description !== undefined) sub.description = String(body.description);
      if (body.version_number !== undefined) sub.version_number = String(body.version_number);
      sub.updated_at = new Date().toISOString();
      return sendJson(res, 200, {
        message: "Updated.",
        data: serializeSubmission(sub),
      });
    }
    if (req.method === "DELETE") {
      if (sub.status !== "draft") {
        return sendJson(res, 409, {
          message: "Only draft submissions may be permanently deleted.",
          code: "DRAFT_DELETE_FORBIDDEN",
        });
      }
      state.submissions.splice(subIndex, 1);
      return sendJson(res, 200, { message: "Draft deleted." });
    }
  }

  const subAssetsMatch = pathname.match(
    /^\/api\/v1\/developer\/submissions\/(\d+)\/assets$/,
  );
  if (req.method === "POST" && subAssetsMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    const sub = state.submissions.find((s) => s.id === Number(subAssetsMatch[1]));
    if (!sub) return sendJson(res, 404, { message: "Submission not found." });
    if (sub.status !== "draft") {
      return sendJson(res, 409, {
        message: "Submission locked.",
        code: "SUBMISSION_LOCKED",
      });
    }
    const rawBuf = await readRawBuffer(req);
    const form = await new Response(rawBuf, { headers: req.headers }).formData();
    const assetType = String(form.get("asset_type") || "screenshot");
    const file = form.get("file");
    const bytes =
      file && typeof file !== "string"
        ? Buffer.from(await file.arrayBuffer())
        : Buffer.from("mock");
    const assetId = state.nextAssetId++;
    const asset = {
      id: assetId,
      submission_id: sub.id,
      asset_type: assetType,
      visibility: "private",
      original_filename:
        file && typeof file !== "string" ? file.name : "asset.png",
      mime_type:
        file && typeof file !== "string" && file.type
          ? file.type
          : "image/png",
      file_size_bytes: bytes.length,
      sort_order: Number(form.get("sort_order") || 0),
      stream_url: `http://127.0.0.1:${PORT}/api/v1/assets/${assetId}`,
      bytes,
    };
    sub.assets.push(asset);
    return sendJson(res, 201, {
      message: "Asset uploaded.",
      data: {
        id: asset.id,
        submission_id: asset.submission_id,
        asset_type: asset.asset_type,
        visibility: asset.visibility,
        original_filename: asset.original_filename,
        mime_type: asset.mime_type,
        file_size_bytes: asset.file_size_bytes,
        sort_order: asset.sort_order,
        stream_url: asset.stream_url,
      },
    });
  }

  const subAssetDelMatch = pathname.match(
    /^\/api\/v1\/developer\/submissions\/(\d+)\/assets\/(\d+)$/,
  );
  if (req.method === "DELETE" && subAssetDelMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    const sub = state.submissions.find((s) => s.id === Number(subAssetDelMatch[1]));
    if (!sub) return sendJson(res, 404, { message: "Not found." });
    const idx = sub.assets.findIndex((a) => a.id === Number(subAssetDelMatch[2]));
    if (idx === -1) return sendJson(res, 404, { message: "Asset not found." });
    sub.assets.splice(idx, 1);
    return sendJson(res, 200, { message: "Asset deleted." });
  }

  const subDeclMatch = pathname.match(
    /^\/api\/v1\/developer\/submissions\/(\d+)\/declaration$/,
  );
  if (req.method === "PUT" && subDeclMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    const sub = state.submissions.find((s) => s.id === Number(subDeclMatch[1]));
    if (!sub) return sendJson(res, 404, { message: "Not found." });
    const body = await readBody(req);
    sub.content_declaration = {
      id: sub.id,
      submission_id: sub.id,
      declared_by: user.id,
      additional_notes: body.additional_notes || null,
      confirmed_accurate: Boolean(body.confirmed_accurate),
      declared_at: body.confirmed_accurate ? new Date().toISOString() : null,
      details: Array.isArray(body.details)
        ? body.details.map((d, i) => ({
            id: i + 1,
            indicator_id: Number(d.indicator_id),
            is_present: Boolean(d.is_present),
            severity: d.is_present ? d.severity : "none",
            developer_notes: d.developer_notes || null,
          }))
        : [],
    };
    return sendJson(res, 200, {
      message: "Declaration saved.",
      data: sub.content_declaration,
    });
  }

  const subSubmitMatch = pathname.match(
    /^\/api\/v1\/developer\/submissions\/(\d+)\/submit$/,
  );
  if (req.method === "POST" && subSubmitMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    const profile = state.developerProfiles.find(
      (p) => p.user_id === user.id && !p.deleted_at,
    );
    if (!profile || profile.verification_status !== "verified" || !hasRole(user, "developer")) {
      return sendJson(res, 403, {
        message: "Only verified developer studios may submit.",
        code: "DEVELOPER_NOT_VERIFIED",
      });
    }
    const sub = state.submissions.find((s) => s.id === Number(subSubmitMatch[1]));
    if (!sub) return sendJson(res, 404, { message: "Not found." });
    if (sub.status !== "draft") {
      return sendJson(res, 409, {
        message: "Invalid transition.",
        code: "INVALID_STATUS_TRANSITION",
      });
    }
    sub.status = sub.update_type === "minor_patch" ? "waiting_for_review" : "submitted";
    sub.submitted_at = new Date().toISOString();
    return sendJson(res, 200, {
      message: "Submitted.",
      data: serializeSubmission(sub),
    });
  }

  const assetStreamMatch = pathname.match(/^\/api\/v1\/assets\/(\d+)$/);
  if (req.method === "GET" && assetStreamMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    const assetId = Number(assetStreamMatch[1]);
    let found = null;
    for (const s of state.submissions) {
      const a = s.assets.find((item) => item.id === assetId);
      if (a) {
        found = a;
        break;
      }
    }
    if (!found) {
      return sendJson(res, 404, {
        message: "Asset not found.",
        code: "ASSET_FILE_MISSING",
      });
    }
    const buf = found.bytes || Buffer.from("asset");
    const range = req.headers.range;
    if (range) {
      const m = String(range).match(/^bytes=(\d+)-(\d*)$/);
      if (!m) {
        res.writeHead(416, { "Content-Range": `bytes */${buf.length}` });
        return res.end();
      }
      const start = Number(m[1]);
      const end = m[2] ? Math.min(Number(m[2]), buf.length - 1) : buf.length - 1;
      const slice = buf.subarray(start, end + 1);
      res.writeHead(206, {
        "Content-Type": found.mime_type,
        "Content-Range": `bytes ${start}-${end}/${buf.length}`,
        "Accept-Ranges": "bytes",
        "Content-Length": String(slice.length),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store, must-revalidate",
      });
      return res.end(slice);
    }
    res.writeHead(200, {
      "Content-Type": found.mime_type,
      "Accept-Ranges": "bytes",
      "Content-Length": String(buf.length),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store, must-revalidate",
    });
    return res.end(buf);
  }

  if (req.method === "GET" && pathname === "/api/v1/evaluator/queue") {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    if (!hasRole(user, "evaluator")) {
      return sendJson(res, 403, { message: "Forbidden.", code: "EVALUATOR_ROLE_REQUIRED" });
    }
    const statusParam = (reqUrl.searchParams.get("status") || "active").toLowerCase();
    const searchParam = (reqUrl.searchParams.get("search") || "").trim().toLowerCase();
    const items = state.submissions
      .filter((s) => s.status !== "draft" && s.submitted_by !== user.id)
      .filter((s) => {
        if (statusParam === "all") return true;
        if (statusParam === "active") {
          return ["waiting_for_review", "ai_unavailable", "under_evaluation"].includes(s.status);
        }
        return s.status === statusParam;
      })
      .filter((s) => {
        if (!searchParam) return true;
        const studio = state.developerProfiles.find((p) => p.id === s.developer_profile_id);
        return (
          s.title.toLowerCase().includes(searchParam) ||
          (studio && studio.studio_name.toLowerCase().includes(searchParam))
        );
      })
      .map((s) => {
        const studio = state.developerProfiles.find((p) => p.id === s.developer_profile_id);
        return {
          submission_id: s.id,
          status: s.status,
          attempt_number: s.attempt_number,
          submitted_at: s.submitted_at,
          game: {
            id: s.game_id,
            title: s.title,
            slug: s.slug,
            game_mode: s.game_mode,
            official_age_category: s.official_age_category ?? null,
          },
          version: {
            id: s.game_id,
            version_number: s.version_number,
            update_type: "initial_release",
          },
          studio: studio
            ? {
                id: studio.id,
                studio_name: studio.studio_name,
                country: studio.country,
                verification_status: studio.verification_status,
                deleted_at: null,
              }
            : null,
          ai_status: s.ai_result?.status ?? null,
          ai_recommended_age_code: s.ai_result?.recommended_age_code ?? null,
          ai_confidence: s.ai_result?.overall_confidence ?? null,
          assigned_evaluator: s.evaluation?.evaluator ?? null,
          started_at: s.evaluation?.started_at ?? null,
        };
      });

    return sendJson(res, 200, {
      data: items,
      links: { first: null, last: null, prev: null, next: null },
      meta: { current_page: 1, last_page: 1, per_page: 15, total: items.length },
    });
  }

  const evalShowMatch = pathname.match(/^\/api\/v1\/evaluator\/reviews\/(\d+)$/);
  if (req.method === "GET" && evalShowMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    if (!hasRole(user, "evaluator")) {
      return sendJson(res, 403, { message: "Forbidden.", code: "EVALUATOR_ROLE_REQUIRED" });
    }
    const sub = state.submissions.find((s) => s.id === Number(evalShowMatch[1]));
    if (!sub) return sendJson(res, 404, { message: "Not found.", code: "SUBMISSION_PARENT_NOT_FOUND" });
    if (sub.status === "draft") {
      return sendJson(res, 403, { message: "Draft not evaluable.", code: "DRAFT_NOT_EVALUABLE" });
    }
    return sendJson(res, 200, {
      data: {
        submission: serializeSubmission(sub),
        evaluation: sub.evaluation ?? null,
        decision_history: sub.decisions ?? [],
        categories: state.classificationCategories,
        indicators: state.classificationIndicators,
      },
    });
  }

  const evalStartMatch = pathname.match(/^\/api\/v1\/evaluator\/reviews\/(\d+)\/start$/);
  if (req.method === "POST" && evalStartMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    if (!hasRole(user, "evaluator")) {
      return sendJson(res, 403, { message: "Forbidden.", code: "EVALUATOR_ROLE_REQUIRED" });
    }
    const sub = state.submissions.find((s) => s.id === Number(evalStartMatch[1]));
    if (!sub) return sendJson(res, 404, { message: "Not found.", code: "SUBMISSION_PARENT_NOT_FOUND" });
    sub.status = "under_evaluation";
    sub.evaluation = sub.evaluation ?? {
      id: sub.id,
      submission_id: sub.id,
      evaluator_id: user.id,
      evaluator: { id: user.id, full_name: user.full_name, username: user.username },
      recommended_category_id: null,
      recommended_category: null,
      assessment_summary: null,
      started_at: new Date().toISOString(),
      completed_at: null,
      details: [],
      updated_at: new Date().toISOString(),
    };
    return sendJson(res, 200, { data: serializeSubmission(sub) });
  }

  const evalAssessMatch = pathname.match(/^\/api\/v1\/evaluator\/reviews\/(\d+)\/assessment$/);
  if (req.method === "PUT" && evalAssessMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    if (!hasRole(user, "evaluator")) {
      return sendJson(res, 403, { message: "Forbidden.", code: "EVALUATOR_ROLE_REQUIRED" });
    }
    const sub = state.submissions.find((s) => s.id === Number(evalAssessMatch[1]));
    if (!sub || !sub.evaluation) return sendJson(res, 409, { message: "Not under evaluation.", code: "SUBMISSION_NOT_UNDER_EVALUATION" });
    const body = await readBody(req);
    const cat = body.recommended_category_id
      ? state.classificationCategories.find((c) => c.id === Number(body.recommended_category_id)) || null
      : null;
    sub.evaluation = {
      ...sub.evaluation,
      recommended_category_id: cat ? cat.id : null,
      recommended_category: cat,
      assessment_summary: body.assessment_summary ?? null,
      details: (body.details || []).map((d, i) => ({
        id: i + 1,
        indicator_id: Number(d.indicator_id),
        is_present: Boolean(d.is_present),
        severity: d.is_present ? d.severity : "none",
        evaluator_notes: d.evaluator_notes ?? null,
      })),
      updated_at: new Date().toISOString(),
    };
    return sendJson(res, 200, { data: sub.evaluation });
  }

  const evalDecisionMatch = pathname.match(/^\/api\/v1\/evaluator\/reviews\/(\d+)\/decision$/);
  if (req.method === "POST" && evalDecisionMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    if (!hasRole(user, "evaluator")) {
      return sendJson(res, 403, { message: "Forbidden.", code: "EVALUATOR_ROLE_REQUIRED" });
    }
    const sub = state.submissions.find((s) => s.id === Number(evalDecisionMatch[1]));
    if (!sub || !sub.evaluation) return sendJson(res, 409, { message: "Not under evaluation.", code: "INVALID_STATUS_TRANSITION" });
    const body = await readBody(req);
    const cat =
      body.decision === "approved" && body.age_category_id
        ? state.classificationCategories.find((c) => c.id === Number(body.age_category_id)) || null
        : null;
    if (cat) {
      sub.official_age_category = cat;
    }
    sub.status = body.decision;
    sub.evaluation.completed_at = new Date().toISOString();
    const decision = {
      id: Date.now(),
      submission_id: sub.id,
      evaluation_id: sub.evaluation.id,
      version_number: sub.version_number,
      attempt_number: sub.attempt_number,
      decided_by: user.id,
      decider: { id: user.id, full_name: user.full_name, username: user.username },
      decision: body.decision,
      age_category: cat,
      decision_reason: body.decision_reason,
      ai_agreed: cat && sub.ai_result?.recommended_category_id ? cat.id === sub.ai_result.recommended_category_id : null,
      decided_at: new Date().toISOString(),
    };
    sub.decisions = [decision, ...(sub.decisions || [])];
    return sendJson(res, 200, {
      data: {
        submission: serializeSubmission(sub),
        evaluation: sub.evaluation,
        decision,
      },
    });
  }

  const aiRetryMatch = pathname.match(/^\/api\/v1\/submissions\/(\d+)\/ai-retry$/);
  if (req.method === "POST" && aiRetryMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    if (!hasRole(user, "evaluator") && !hasRole(user, "admin")) {
      return sendJson(res, 403, { message: "Forbidden.", code: "AI_RETRY_FORBIDDEN" });
    }
    const sub = state.submissions.find((s) => s.id === Number(aiRetryMatch[1]));
    if (!sub) return sendJson(res, 404, { message: "Not found." });
    sub.status = "ai_analysis";
    return sendJson(res, 200, { data: serializeSubmission(sub) });
  }

  if (req.method === "GET" && pathname === "/api/v1/notifications") {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    const unreadOnly = reqUrl.searchParams.get("unread_only") === "true" || reqUrl.searchParams.get("unread_only") === "1";
    const userItems = state.notifications.filter((n) => n.user_id === user.id);
    const unreadCount = userItems.filter((n) => !n.read_at).length;
    const filtered = unreadOnly ? userItems.filter((n) => !n.read_at) : userItems;
    return sendJson(res, 200, {
      data: filtered.map((n) => ({ ...n, is_read: Boolean(n.read_at) })),
      meta: {
        current_page: 1,
        last_page: 1,
        per_page: 15,
        total: filtered.length,
        unread_count: unreadCount,
      },
    });
  }

  if (req.method === "POST" && pathname === "/api/v1/notifications/read-all") {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    let updatedCount = 0;
    const nowIso = new Date().toISOString();
    for (const n of state.notifications) {
      if (n.user_id === user.id && !n.read_at) {
        n.read_at = nowIso;
        updatedCount++;
      }
    }
    return sendJson(res, 200, {
      message: "All notifications marked as read.",
      data: { updated_count: updatedCount, unread_count: 0 },
    });
  }

  const notifReadMatch = pathname.match(/^\/api\/v1\/notifications\/(\d+)\/read$/);
  if (req.method === "PATCH" && notifReadMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    const notif = state.notifications.find((n) => n.id === Number(notifReadMatch[1]));
    if (!notif) return sendJson(res, 404, { message: "Not found." });
    if (notif.user_id !== user.id) {
      return sendJson(res, 403, { message: "Forbidden.", code: "NOTIFICATION_ACCESS_FORBIDDEN" });
    }
    notif.read_at = notif.read_at ?? new Date().toISOString();
    return sendJson(res, 200, {
      message: "Notification marked as read.",
      data: { ...notif, is_read: true },
    });
  }

  if (req.method === "GET" && pathname === "/api/v1/developer/dashboard") {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    const profile = state.developerProfiles.find((p) => p.user_id === user.id && !p.deleted_at) || null;
    const unreadCount = state.notifications.filter((n) => n.user_id === user.id && !n.read_at).length;
    if (!profile) {
      return sendJson(res, 200, {
        message: "Developer dashboard retrieved successfully.",
        data: {
          studio_profile: null,
          profile_archived: false,
          counts: { total_games: 0, draft_count: 0, in_review_count: 0, revision_required_count: 0, approved_count: 0, rejected_count: 0, released_count: 0 },
          recent_submissions: [],
          unread_notifications_count: unreadCount,
        },
      });
    }
    const ownedSubs = state.submissions.filter((s) => s.developer_profile_id === profile.id);
    const recentSubmissions = ownedSubs.slice(0, 5).map((s) => ({
      id: s.game_id,
      developer_profile_id: s.developer_profile_id,
      title: s.title,
      slug: s.slug,
      description: s.description,
      publisher_name: s.publisher_name,
      game_mode: s.game_mode,
      primary_language: s.primary_language,
      release_status: s.release_status ?? "unreleased",
      release_date: s.release_date ?? null,
      official_age_category: s.official_age_category ?? null,
      latest_submission: {
        id: s.id,
        game_version_id: s.game_version_id,
        version_number: s.version_number,
        attempt_number: s.attempt_number,
        status: s.status,
        assets_count: s.assets.length,
        submitted_at: s.submitted_at,
        created_at: s.created_at,
        updated_at: s.updated_at,
      },
    }));
    const counts = {
      total_games: ownedSubs.length,
      draft_count: ownedSubs.filter((s) => s.status === "draft").length,
      in_review_count: ownedSubs.filter((s) => ["submitted", "validation", "ai_analysis", "waiting_for_review", "ai_unavailable", "under_evaluation"].includes(s.status)).length,
      revision_required_count: ownedSubs.filter((s) => s.status === "revision_required").length,
      approved_count: ownedSubs.filter((s) => s.status === "approved").length,
      rejected_count: ownedSubs.filter((s) => s.status === "rejected").length,
      released_count: ownedSubs.filter((s) => (s.release_status ?? "unreleased") === "released").length,
    };
    return sendJson(res, 200, {
      message: "Developer dashboard retrieved successfully.",
      data: {
        studio_profile: serializeDeveloperProfile(profile, false),
        profile_archived: false,
        counts,
        recent_submissions: recentSubmissions,
        unread_notifications_count: unreadCount,
      },
    });
  }

  const trackerMatch = pathname.match(/^\/api\/v1\/developer\/submissions\/(\d+)\/tracker$/);
  if (req.method === "GET" && trackerMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    const sub = state.submissions.find((s) => s.id === Number(trackerMatch[1]));
    if (!sub) return sendJson(res, 404, { message: "Not found." });
    const profile = state.developerProfiles.find((p) => p.id === sub.developer_profile_id && !p.deleted_at);
    if (!profile || profile.user_id !== user.id) {
      return sendJson(res, 403, { message: "Forbidden.", code: "SUBMISSION_ACCESS_FORBIDDEN" });
    }
  return sendJson(res, 200, {
      message: "Submission tracker retrieved successfully.",
      data: {
        submission: serializeSubmission(sub),
        ai_result: sub.ai_result ?? null,
        latest_ai_job: null,
        decision_history: sub.decisions ?? [],
        audit_timeline: [
          {
            id: 1,
            action: "developer.submission_submitted",
            label: "Pengajuan dikirim untuk verifikasi IGRS",
            actor_type: "human",
            created_at: sub.submitted_at ?? sub.created_at,
          },
        ],
      },
    });
  }

  // --- Admin Governance (E2-S5b / Issue #31) ---
  if (req.method === "GET" && pathname === "/api/v1/admin/dashboard") {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    if (!hasRole(user, "admin")) {
      return sendJson(res, 403, { message: "Forbidden.", code: "ADMIN_ROLE_REQUIRED" });
    }
    const nonArchivedUsers = state.users.filter((u) => !u.deleted_at);
    const archivedUsers = state.users.filter((u) => Boolean(u.deleted_at));
    const unreadCount = state.notifications.filter((n) => n.user_id === user.id && !n.read_at).length;
    return sendJson(res, 200, {
      data: {
        user_counts: {
          total: nonArchivedUsers.length,
          active: nonArchivedUsers.filter((u) => u.account_status === "active").length,
          suspended: nonArchivedUsers.filter((u) => u.account_status === "suspended").length,
          archived: archivedUsers.length,
        },
        developer_counts: {
          pending: state.developerProfiles.filter((p) => !p.deleted_at && p.verification_status === "pending").length,
          verified: state.developerProfiles.filter((p) => !p.deleted_at && p.verification_status === "verified").length,
          rejected: state.developerProfiles.filter((p) => !p.deleted_at && p.verification_status === "rejected").length,
        },
        submission_counts: {
          total_games: state.submissions.length,
          released_games: state.submissions.filter((s) => (s.release_status ?? "unreleased") === "released").length,
          in_review: state.submissions.filter((s) => ["submitted", "validation", "ai_analysis", "waiting_for_review", "ai_unavailable", "under_evaluation"].includes(s.status)).length,
          revision_required: state.submissions.filter((s) => s.status === "revision_required").length,
          approved: state.submissions.filter((s) => s.status === "approved").length,
          rejected: state.submissions.filter((s) => s.status === "rejected").length,
        },
        settings_counts: {
          categories_count: state.classificationCategories.length,
          active_indicators_count: state.classificationIndicators.filter((i) => i.is_active).length,
          total_indicators_count: state.classificationIndicators.length,
        },
        recent_audit_logs: state.auditLogs.slice(0, 10),
        unread_notifications_count: unreadCount,
      },
    });
  }

  if (req.method === "GET" && pathname === "/api/v1/admin/audit-logs") {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    if (!hasRole(user, "admin")) {
      return sendJson(res, 403, { message: "Forbidden.", code: "ADMIN_ROLE_REQUIRED" });
    }
    const action = reqUrl.searchParams.get("action") || "";
    const actorType = reqUrl.searchParams.get("actor_type") || "";
    const filtered = state.auditLogs.filter((l) => {
      if (action && !l.action.includes(action)) return false;
      if (actorType && l.actor_type !== actorType) return false;
      return true;
    });
    return sendJson(res, 200, {
      data: filtered,
      meta: { current_page: 1, last_page: 1, per_page: 20, total: filtered.length },
    });
  }

  if (req.method === "GET" && pathname === "/api/v1/admin/settings") {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    if (!hasRole(user, "admin")) {
      return sendJson(res, 403, { message: "Forbidden.", code: "ADMIN_ROLE_REQUIRED" });
    }
    return sendJson(res, 200, {
      data: {
        categories: state.classificationCategories,
        indicators: state.classificationIndicators,
      },
    });
  }

  const adminCatPatch = pathname.match(/^\/api\/v1\/admin\/settings\/categories\/(\d+)$/);
  if (req.method === "PATCH" && adminCatPatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    if (!hasRole(user, "admin")) {
      return sendJson(res, 403, { message: "Forbidden.", code: "ADMIN_ROLE_REQUIRED" });
    }
    const cat = state.classificationCategories.find((c) => c.id === Number(adminCatPatch[1]));
    if (!cat) return sendJson(res, 404, { message: "Not found." });
    const body = await readBody(req);
    if (body.name !== undefined) cat.name = body.name;
    if (body.description !== undefined) cat.description = body.description;
    return sendJson(res, 200, { message: "Category updated.", data: cat });
  }

  if (req.method === "POST" && pathname === "/api/v1/admin/settings/indicators") {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    if (!hasRole(user, "admin")) {
      return sendJson(res, 403, { message: "Forbidden.", code: "ADMIN_ROLE_REQUIRED" });
    }
    const body = await readBody(req);
    if (state.classificationIndicators.some((i) => i.code === body.code)) {
      return sendJson(res, 422, { message: "Validation failed.", errors: { code: ["Kode indikator sudah terdaftar."] } });
    }
    const minAgeCat = body.default_min_age_category_id
      ? state.classificationCategories.find((c) => c.id === Number(body.default_min_age_category_id)) || null
      : null;
    const created = {
      id: state.nextIndicatorId++,
      code: body.code,
      name: body.name,
      description: body.description,
      sort_order: state.classificationIndicators.length + 1,
      is_active: body.is_active !== false,
      default_min_age_category: minAgeCat,
    };
    state.classificationIndicators.push(created);
    return sendJson(res, 201, { message: "Indicator created.", data: created });
  }

  const adminIndPatch = pathname.match(/^\/api\/v1\/admin\/settings\/indicators\/(\d+)$/);
  if (req.method === "PATCH" && adminIndPatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    if (!hasRole(user, "admin")) {
      return sendJson(res, 403, { message: "Forbidden.", code: "ADMIN_ROLE_REQUIRED" });
    }
    const ind = state.classificationIndicators.find((i) => i.id === Number(adminIndPatch[1]));
    if (!ind) return sendJson(res, 404, { message: "Not found." });
    const body = await readBody(req);
    if (body.is_active === false) {
      const otherActive = state.classificationIndicators.filter((i) => i.id !== ind.id && i.is_active).length;
      if (otherActive === 0) {
        return sendJson(res, 409, {
          message: "At least one classification indicator must remain active.",
          code: "CANNOT_DEACTIVATE_LAST_INDICATOR",
        });
      }
    }
    if (body.name !== undefined) ind.name = body.name;
    if (body.description !== undefined) ind.description = body.description;
    if (body.is_active !== undefined) ind.is_active = Boolean(body.is_active);
    if (body.default_min_age_category_id !== undefined) {
      ind.default_min_age_category = body.default_min_age_category_id
        ? state.classificationCategories.find((c) => c.id === Number(body.default_min_age_category_id)) || null
        : null;
    }
    return sendJson(res, 200, { message: "Indicator updated.", data: ind });
  }

  if (req.method === "GET" && pathname === "/api/v1/admin/users") {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    if (!hasRole(user, "admin")) {
      return sendJson(res, 403, { message: "Forbidden.", code: "ADMIN_ROLE_REQUIRED" });
    }
    const includeTrashed = reqUrl.searchParams.get("include_trashed") === "true" || reqUrl.searchParams.get("include_trashed") === "1";
    const search = (reqUrl.searchParams.get("search") || "").toLowerCase();
    const roleFilter = reqUrl.searchParams.get("role") || "";
    const statusFilter = reqUrl.searchParams.get("account_status") || "";
    const filtered = state.users
      .filter((u) => (includeTrashed ? true : !u.deleted_at))
      .filter((u) => {
        if (search && !`${u.full_name} ${u.email} ${u.username}`.toLowerCase().includes(search)) return false;
        if (roleFilter && !u.roles.some((r) => r.slug === roleFilter)) return false;
        if (statusFilter && u.account_status !== statusFilter) return false;
        return true;
      })
      .map((u) => ({ ...sanitizeUser(u), deleted_at: u.deleted_at ?? null }));
    return sendJson(res, 200, {
      data: filtered,
      meta: { current_page: 1, last_page: 1, per_page: 15, total: filtered.length },
    });
  }

  const adminUserRoleMatch = pathname.match(/^\/api\/v1\/admin\/users\/(\d+)\/roles$/);
  if (req.method === "PATCH" && adminUserRoleMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    if (!hasRole(user, "admin")) {
      return sendJson(res, 403, { message: "Forbidden.", code: "ADMIN_ROLE_REQUIRED" });
    }
    const target = state.users.find((u) => u.id === Number(adminUserRoleMatch[1]) && !u.deleted_at);
    if (!target) return sendJson(res, 404, { message: "Not found." });
    if (target.id === user.id) {
      return sendJson(res, 403, { message: "Cannot modify own roles.", code: "SELF_ROLE_MODIFICATION_FORBIDDEN" });
    }
    const body = await readBody(req);
    const roleMap = {
      player: { id: 1, slug: "player", name: "Player" },
      developer: { id: 2, slug: "developer", name: "Developer" },
      evaluator: { id: 3, slug: "evaluator", name: "Evaluator" },
      admin: { id: 4, slug: "admin", name: "Administrator" },
    };
    target.roles = (body.role_slugs || []).map((s) => roleMap[s]).filter(Boolean);
    return sendJson(res, 200, { message: "Roles updated.", data: { ...sanitizeUser(target), deleted_at: target.deleted_at ?? null } });
  }

  const adminUserStatusMatch = pathname.match(/^\/api\/v1\/admin\/users\/(\d+)\/status$/);
  if (req.method === "PATCH" && adminUserStatusMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    if (!hasRole(user, "admin")) {
      return sendJson(res, 403, { message: "Forbidden.", code: "ADMIN_ROLE_REQUIRED" });
    }
    const target = state.users.find((u) => u.id === Number(adminUserStatusMatch[1]) && !u.deleted_at);
    if (!target) return sendJson(res, 404, { message: "Not found." });
    if (target.id === user.id) {
      return sendJson(res, 403, { message: "Cannot modify own status.", code: "SELF_STATUS_MODIFICATION_FORBIDDEN" });
    }
    const body = await readBody(req);
    target.account_status = body.account_status;
    return sendJson(res, 200, { message: "Status updated.", data: { ...sanitizeUser(target), deleted_at: target.deleted_at ?? null } });
  }

  const adminUserDeleteMatch = pathname.match(/^\/api\/v1\/admin\/users\/(\d+)$/);
  if (req.method === "DELETE" && adminUserDeleteMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    if (!hasRole(user, "admin")) {
      return sendJson(res, 403, { message: "Forbidden.", code: "ADMIN_ROLE_REQUIRED" });
    }
    const target = state.users.find((u) => u.id === Number(adminUserDeleteMatch[1]) && !u.deleted_at);
    if (!target) return sendJson(res, 404, { message: "Not found." });
    if (target.id === user.id) {
      return sendJson(res, 403, { message: "Cannot archive own account.", code: "SELF_DELETION_FORBIDDEN" });
    }
    target.deleted_at = new Date().toISOString();
    return sendJson(res, 200, { message: "User archived.", data: { ...sanitizeUser(target), deleted_at: target.deleted_at } });
  }

  const adminUserRestoreMatch = pathname.match(/^\/api\/v1\/admin\/users\/(\d+)\/restore$/);
  if (req.method === "POST" && adminUserRestoreMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    if (!hasRole(user, "admin")) {
      return sendJson(res, 403, { message: "Forbidden.", code: "ADMIN_ROLE_REQUIRED" });
    }
    const target = state.users.find((u) => u.id === Number(adminUserRestoreMatch[1]) && Boolean(u.deleted_at));
    if (!target) return sendJson(res, 404, { message: "Not found." });
    target.deleted_at = null;
    return sendJson(res, 200, { message: "User restored.", data: { ...sanitizeUser(target), deleted_at: null } });
  }

  // --- Public Catalog, Rating Guide & Media Stream (E3-S1) ---
  if (req.method === "GET" && pathname === "/api/v1/public/rating-guide") {
    const releasedCount = state.submissions.filter(
      (s) =>
        s.release_status === "released" &&
        Boolean(s.official_age_category) &&
        Boolean(s.is_published_version) &&
        s.status === "approved",
    ).length;
    const verifiedStudiosCount = state.developerProfiles.filter(
      (p) => !p.deleted_at && p.verification_status === "verified",
    ).length;
    return sendJson(res, 200, {
      message: "Public IGRS rating guide retrieved successfully.",
      data: {
        categories: state.classificationCategories,
        indicators: state.classificationIndicators.filter((i) => i.is_active),
        disclaimer: {
          is_simulation: true,
          title: "Simulasi Sistem Pendukung Klasifikasi Usia Game Indonesia",
          body: "Platform IGRS ini merupakan simulasi edukatif berbasis Permenkominfo No. 2 Tahun 2024 dan bukan penetapan klasifikasi hukum resmi pemerintah.",
        },
        stats: {
          released_games_count: releasedCount,
          verified_studios_count: verifiedStudiosCount,
          categories_count: state.classificationCategories.length,
        },
      },
    });
  }

  if (req.method === "GET" && pathname === "/api/v1/public/games") {
    const search = (reqUrl.searchParams.get("search") || reqUrl.searchParams.get("q") || "").trim().toLowerCase();
    const ageFilter = [
      ...reqUrl.searchParams.getAll("age_category"),
      ...reqUrl.searchParams.getAll("age_category[]"),
    ].flatMap((v) => v.split(",")).map((v) => v.trim().toUpperCase()).filter(Boolean);
    const genreFilter = [
      ...reqUrl.searchParams.getAll("genre"),
      ...reqUrl.searchParams.getAll("genre[]"),
    ].flatMap((v) => v.split(",")).map((v) => v.trim().toLowerCase()).filter(Boolean);
    const platformFilter = [
      ...reqUrl.searchParams.getAll("platform"),
      ...reqUrl.searchParams.getAll("platform[]"),
    ].flatMap((v) => v.split(",")).map((v) => v.trim().toLowerCase()).filter(Boolean);
    const modeFilter = (reqUrl.searchParams.get("game_mode") || "").trim().toLowerCase();

    const visible = state.submissions
      .filter(
        (s) =>
          s.release_status === "released" &&
          Boolean(s.official_age_category) &&
          Boolean(s.is_published_version) &&
          s.status === "approved",
      )
      .filter((s) => {
        const studio = state.developerProfiles.find((p) => p.id === s.developer_profile_id && !p.deleted_at);
        if (!studio || studio.verification_status !== "verified") return false;
        if (search && !`${s.title} ${s.description} ${studio.studio_name}`.toLowerCase().includes(search)) return false;
        if (ageFilter.length > 0 && !ageFilter.includes(s.official_age_category.code)) return false;
        const gSlugs = state.genres.filter((g) => s.genre_ids.includes(g.id)).map((g) => g.slug);
        if (genreFilter.length > 0 && !genreFilter.some((slug) => gSlugs.includes(slug))) return false;
        const pSlugs = state.platforms.filter((p) => s.platform_ids.includes(p.id)).map((p) => p.slug);
        if (platformFilter.length > 0 && !platformFilter.some((slug) => pSlugs.includes(slug))) return false;
        if (modeFilter && s.game_mode !== modeFilter) return false;
        return true;
      })
      .map((s) => {
        const studio = state.developerProfiles.find((p) => p.id === s.developer_profile_id);
        const cover = (s.assets || []).find((a) => a.asset_type === "cover") || null;
        return {
          id: s.game_id,
          title: s.title,
          slug: s.slug,
          description: s.description,
          publisher_name: s.publisher_name ?? null,
          game_mode: s.game_mode,
          primary_language: s.primary_language,
          release_status: s.release_status,
          release_date: s.release_date ?? null,
          studio: studio ? { id: studio.id, studio_name: studio.studio_name, country: studio.country } : null,
          official_age_category: s.official_age_category,
          published_version: {
            id: s.version_id ?? s.game_id,
            version_number: s.version_number,
            published_at: s.published_at ?? null,
          },
          genres: state.genres.filter((g) => s.genre_ids.includes(g.id)),
          platforms: state.platforms.filter((p) => s.platform_ids.includes(p.id)),
          cover_asset_id: cover ? cover.id : null,
          cover_url: cover ? `http://127.0.0.1:${PORT}/api/v1/public/assets/${cover.id}` : null,
        };
      });

    return sendJson(res, 200, {
      data: visible,
      links: { first: null, last: null, prev: null, next: null },
      meta: { current_page: 1, last_page: 1, per_page: 12, total: visible.length },
      taxonomies: {
        age_categories: state.classificationCategories,
        genres: state.genres,
        platforms: state.platforms,
      },
    });
  }

  const publicAssetMatch = pathname.match(/^\/api\/v1\/public\/assets\/(\d+)$/);
  if (req.method === "GET" && publicAssetMatch) {
    const assetId = Number(publicAssetMatch[1]);
    for (const s of state.submissions) {
      if (
        s.release_status !== "released" ||
        !s.official_age_category ||
        !s.is_published_version ||
        s.status !== "approved"
      ) {
        continue;
      }
      const asset = (s.assets || []).find(
        (a) => a.id === assetId && (a.asset_type === "cover" || a.asset_type === "screenshot"),
      );
      if (asset) {
        res.writeHead(200, {
          "Content-Type": asset.mime_type,
          "Content-Length": String(asset.bytes.length),
          "X-Content-Type-Options": "nosniff",
        });
        res.end(asset.bytes);
        return;
      }
    }
    return sendJson(res, 404, { message: "Public asset not found.", code: "PUBLIC_ASSET_NOT_FOUND" });
  }

  const findVisibleGameSubmission = (slug) => {
    const sub = state.submissions.find(
      (s) =>
        s.slug === slug &&
        s.release_status === "released" &&
        Boolean(s.official_age_category) &&
        Boolean(s.is_published_version) &&
        s.status === "approved",
    );
    if (!sub) return null;
    const studio = state.developerProfiles.find((p) => p.id === sub.developer_profile_id && !p.deleted_at);
    if (!studio || studio.verification_status !== "verified") return null;
    return { sub, studio };
  };

  const buildRatingSummary = (gameId) => {
    const rows = state.communityRatings.filter((r) => r.game_id === gameId && !r.deleted_at);
    const total = rows.length;
    if (total === 0) {
      return {
        total_ratings: 0,
        overall_average: null,
        aspects: { gameplay: null, visuals: null, audio: null, story: null, value: null },
        distribution: { "5": 0, "4": 0, "3": 0, "2": 0, "1": 0 },
      };
    }
    const avg = (k) => Number((rows.reduce((a, r) => a + r[k], 0) / total).toFixed(2));
    const dist = { "5": 0, "4": 0, "3": 0, "2": 0, "1": 0 };
    for (const r of rows) {
      const star = String(Math.min(5, Math.max(1, Math.round(r.overall_rating))));
      dist[star] += 1;
    }
    return {
      total_ratings: total,
      overall_average: avg("overall_rating"),
      aspects: {
        gameplay: avg("gameplay_rating"),
        visuals: avg("visuals_rating"),
        audio: avg("audio_rating"),
        story: avg("story_rating"),
        value: avg("value_rating"),
      },
      distribution: dist,
    };
  };

  const evaluateCoiConflict = (sub, studio, user) => {
    if (!hasRole(user, "player")) {
      return { code: "PLAYER_ROLE_REQUIRED", message: "Only accounts with the Player role may submit community ratings." };
    }
    if (studio.user_id === user.id || sub.submitted_by === user.id) {
      return { code: "COI_SELF_RATING_FORBIDDEN", message: "Developers cannot rate or review their own studio games (RULE-06)." };
    }
    if (sub.evaluation?.evaluator_id === user.id) {
      return { code: "COI_EVALUATOR_CONFLICT_FORBIDDEN", message: "Evaluators cannot submit community ratings on games they evaluated (RULE-06)." };
    }
    return null;
  };

  const publicDetailMatch = pathname.match(/^\/api\/v1\/public\/games\/([^/]+)$/);
  if (req.method === "GET" && publicDetailMatch) {
    const slug = decodeURIComponent(publicDetailMatch[1]);
    const found = findVisibleGameSubmission(slug);
    if (!found) {
      return sendJson(res, 404, { message: "Public game not found.", code: "PUBLIC_GAME_NOT_FOUND" });
    }
    const { sub, studio } = found;
    const cover = (sub.assets || []).find((a) => a.asset_type === "cover") || null;
    const screenshots = (sub.assets || [])
      .filter((a) => a.asset_type === "screenshot")
      .map((a) => ({
        id: a.id,
        original_filename: a.original_filename,
        sort_order: a.sort_order,
        image_url: `http://127.0.0.1:${PORT}/api/v1/public/assets/${a.id}`,
      }));

    return sendJson(res, 200, {
      message: "Public game detail retrieved successfully.",
      data: {
        id: sub.game_id,
        title: sub.title,
        slug: sub.slug,
        description: sub.description,
        publisher_name: sub.publisher_name ?? null,
        game_mode: sub.game_mode,
        primary_language: sub.primary_language,
        release_status: sub.release_status,
        release_date: sub.release_date ?? null,
        studio: { id: studio.id, studio_name: studio.studio_name, country: studio.country },
        official_age_category: sub.official_age_category,
        published_version: {
          id: sub.version_id ?? sub.game_id,
          version_number: sub.version_number,
          update_type: sub.update_type ?? "initial_release",
          changelog: sub.changelog ?? null,
          published_at: sub.published_at ?? null,
        },
        version_history: [
          {
            id: sub.version_id ?? sub.game_id,
            version_number: sub.version_number,
            update_type: sub.update_type ?? "initial_release",
            changelog: sub.changelog ?? null,
            is_published_version: true,
            published_at: sub.published_at ?? null,
          },
        ],
        genres: state.genres.filter((g) => sub.genre_ids.includes(g.id)),
        platforms: state.platforms.filter((p) => sub.platform_ids.includes(p.id)),
        cover_asset_id: cover ? cover.id : null,
        cover_url: cover ? `http://127.0.0.1:${PORT}/api/v1/public/assets/${cover.id}` : null,
        screenshots,
        official_content_indicators: (sub.evaluation?.details || []).filter((d) => d.is_present).map((d) => ({
          indicator: d.indicator,
          severity: d.severity,
        })),
        community_rating_summary: buildRatingSummary(sub.game_id),
      },
    });
  }

  const publicReviewsMatch = pathname.match(/^\/api\/v1\/public\/games\/([^/]+)\/reviews$/);
  if (req.method === "GET" && publicReviewsMatch) {
    const slug = decodeURIComponent(publicReviewsMatch[1]);
    const found = findVisibleGameSubmission(slug);
    if (!found) {
      return sendJson(res, 404, { message: "Public game not found.", code: "PUBLIC_GAME_NOT_FOUND" });
    }
    let rows = state.communityRatings.filter((r) => r.game_id === found.sub.game_id && !r.deleted_at);
    if (reqUrl.searchParams.get("has_review") === "1" || reqUrl.searchParams.get("has_review") === "true") {
      rows = rows.filter((r) => Boolean(r.review_body));
    }
    const sort = reqUrl.searchParams.get("sort") || "latest";
    rows = [...rows].sort((a, b) => {
      if (sort === "highest") return b.overall_rating - a.overall_rating || b.id - a.id;
      if (sort === "lowest") return a.overall_rating - b.overall_rating || b.id - a.id;
      return b.id - a.id;
    });
    return sendJson(res, 200, {
      data: rows,
      links: { first: null, last: null, prev: null, next: null },
      meta: { current_page: 1, last_page: 1, per_page: 10, total: rows.length },
    });
  }

  const meRatingMatch = pathname.match(/^\/api\/v1\/games\/([^/]+)\/community-rating\/me$/);
  if (req.method === "GET" && meRatingMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    const slug = decodeURIComponent(meRatingMatch[1]);
    const found = findVisibleGameSubmission(slug);
    if (!found) {
      return sendJson(res, 404, { message: "Public game not found.", code: "PUBLIC_GAME_NOT_FOUND" });
    }
    const conflict = evaluateCoiConflict(found.sub, found.studio, user);
    const activeRating = state.communityRatings.find(
      (r) => r.game_id === found.sub.game_id && r.user_id === user.id && !r.deleted_at,
    ) || null;
    return sendJson(res, 200, {
      message: "Community rating eligibility retrieved successfully.",
      data: {
        can_rate: conflict === null,
        conflict_code: conflict ? conflict.code : null,
        conflict_reason: conflict ? conflict.message : null,
        rating: activeRating,
      },
    });
  }

  const mutateRatingMatch = pathname.match(/^\/api\/v1\/games\/([^/]+)\/community-rating$/);
  if (req.method === "PUT" && mutateRatingMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    const slug = decodeURIComponent(mutateRatingMatch[1]);
    const found = findVisibleGameSubmission(slug);
    if (!found) {
      return sendJson(res, 404, { message: "Public game not found.", code: "PUBLIC_GAME_NOT_FOUND" });
    }
    const conflict = evaluateCoiConflict(found.sub, found.studio, user);
    if (conflict) {
      return sendJson(res, 403, { message: conflict.message, code: conflict.code });
    }
    const body = await readBody(req);
    const g = Number(body.gameplay_rating);
    const v = Number(body.visuals_rating);
    const a = Number(body.audio_rating);
    const s = Number(body.story_rating);
    const val = Number(body.value_rating);
    const overall = Number(((g + v + a + s + val) / 5).toFixed(2));
    const nowIso = new Date().toISOString();
    let existing = state.communityRatings.find(
      (r) => r.game_id === found.sub.game_id && r.user_id === user.id,
    );
    if (existing) {
      existing.gameplay_rating = g;
      existing.visuals_rating = v;
      existing.audio_rating = a;
      existing.story_rating = s;
      existing.value_rating = val;
      existing.overall_rating = overall;
      existing.review_title = body.review_title ?? null;
      existing.review_body = body.review_body ?? null;
      existing.deleted_at = null;
      existing.updated_at = nowIso;
    } else {
      existing = {
        id: state.nextCommunityRatingId++,
        game_id: found.sub.game_id,
        user_id: user.id,
        gameplay_rating: g,
        visuals_rating: v,
        audio_rating: a,
        story_rating: s,
        value_rating: val,
        overall_rating: overall,
        review_title: body.review_title ?? null,
        review_body: body.review_body ?? null,
        reviewer: {
          id: user.id,
          full_name: user.full_name,
          username: user.username,
          profile_picture: user.profile_picture,
        },
        deleted_at: null,
        created_at: nowIso,
        updated_at: nowIso,
      };
      state.communityRatings.push(existing);
    }
    return sendJson(res, 200, {
      message: "Community rating saved successfully.",
      data: { rating: existing, summary: buildRatingSummary(found.sub.game_id) },
    });
  }

  if (req.method === "DELETE" && mutateRatingMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    const slug = decodeURIComponent(mutateRatingMatch[1]);
    const found = findVisibleGameSubmission(slug);
    if (!found) {
      return sendJson(res, 404, { message: "Public game not found.", code: "PUBLIC_GAME_NOT_FOUND" });
    }
    const conflict = evaluateCoiConflict(found.sub, found.studio, user);
    if (conflict) {
      return sendJson(res, 403, { message: conflict.message, code: conflict.code });
    }
    const existing = state.communityRatings.find(
      (r) => r.game_id === found.sub.game_id && r.user_id === user.id && !r.deleted_at,
    );
    if (!existing) {
      return sendJson(res, 404, { message: "Community rating not found.", code: "COMMUNITY_RATING_NOT_FOUND" });
    }
    existing.deleted_at = new Date().toISOString();
    return sendJson(res, 200, {
      message: "Community rating removed successfully.",
      data: { summary: buildRatingSummary(found.sub.game_id) },
    });
  }

  const fbContextMatch = pathname.match(/^\/api\/v1\/games\/([^/]+)\/feedback-context$/);
  if (req.method === "GET" && fbContextMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    const slug = decodeURIComponent(fbContextMatch[1]);
    const found = findVisibleGameSubmission(slug);
    if (!found) {
      return sendJson(res, 404, { message: "Public game not found.", code: "PUBLIC_GAME_NOT_FOUND" });
    }
    const hasPlayerRole = hasRole(user, "player");
    const isOwnGame = found.studio && found.studio.user_id === user.id;
    const hasPendingFeedback = state.contentFeedbacks.some(
      (f) => f.game_id === found.sub.game_id && f.user_id === user.id && (f.status === "pending" || f.status === "reviewed"),
    );
    const recentReviews = state.communityRatings.filter(
      (r) => r.game_id === found.sub.game_id && !r.deleted_at && r.review_body,
    );
    return sendJson(res, 200, {
      message: "Feedback context loaded.",
      data: {
        game: { id: found.sub.game_id, title: found.sub.title, slug: found.sub.slug },
        can_submit_feedback: hasPlayerRole && !isOwnGame && !hasPendingFeedback,
        feedback_conflict_code: !hasPlayerRole
          ? "PLAYER_ROLE_REQUIRED"
          : isOwnGame
            ? "COI_SELF_FEEDBACK_FORBIDDEN"
            : hasPendingFeedback
              ? "FEEDBACK_ALREADY_PENDING"
              : null,
        feedback_conflict_reason: !hasPlayerRole
          ? "Hanya pengguna dengan peran Player yang dapat mengirim masukan konten."
          : isOwnGame
            ? "Pemilik studio tidak dapat mengirim masukan untuk game miliknya."
            : hasPendingFeedback
              ? "Anda masih memiliki masukan konten aktif pada game ini."
              : null,
        can_submit_report: hasPlayerRole,
        report_conflict_code: !hasPlayerRole ? "PLAYER_ROLE_REQUIRED" : null,
        report_conflict_reason: !hasPlayerRole
          ? "Hanya pengguna dengan peran Player yang dapat mengirim laporan komunitas."
          : null,
        indicators: state.classificationIndicators.filter((i) => i.is_active),
        recent_reviews: recentReviews,
      },
    });
  }

  const postFeedbackMatch = pathname.match(/^\/api\/v1\/games\/([^/]+)\/content-feedback$/);
  if (req.method === "POST" && postFeedbackMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    const slug = decodeURIComponent(postFeedbackMatch[1]);
    const found = findVisibleGameSubmission(slug);
    if (!found) {
      return sendJson(res, 404, { message: "Public game not found.", code: "PUBLIC_GAME_NOT_FOUND" });
    }
    if (found.studio && found.studio.user_id === user.id) {
      return sendJson(res, 403, { message: "Conflict of interest.", code: "COI_SELF_FEEDBACK_FORBIDDEN" });
    }
    const body = await readBody(req);
    const nowIso = new Date().toISOString();
    const indicator = body.indicator_id
      ? state.classificationIndicators.find((i) => i.id === Number(body.indicator_id)) || null
      : null;
    const item = {
      id: state.nextFeedbackId++,
      game_id: found.sub.game_id,
      user_id: user.id,
      feedback_type: body.feedback_type || "other",
      suggested_severity: body.suggested_severity ?? null,
      description: String(body.description || "").trim(),
      evidence_note: body.evidence_note ? String(body.evidence_note).trim() : null,
      status: "pending",
      resolution_notes: null,
      reviewed_at: null,
      created_at: nowIso,
      updated_at: nowIso,
      game: {
        id: found.sub.game_id,
        title: found.sub.title,
        slug: found.sub.slug,
        release_status: found.sub.release_status || "released",
      },
      game_version: { id: 1, version_number: found.sub.version_number || "1.0.0" },
      indicator,
      reporter: { id: user.id, full_name: user.full_name, username: user.username },
      reviewer: null,
    };
    state.contentFeedbacks.push(item);
    return sendJson(res, 201, {
      message: "Masukan konten berhasil dikirim dan masuk ke antrean Evaluator.",
      data: item,
    });
  }

  const postReportMatch = pathname.match(/^\/api\/v1\/games\/([^/]+)\/reports$/);
  if (req.method === "POST" && postReportMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    const slug = decodeURIComponent(postReportMatch[1]);
    const found = findVisibleGameSubmission(slug);
    if (!found) {
      return sendJson(res, 404, { message: "Public game not found.", code: "PUBLIC_GAME_NOT_FOUND" });
    }
    const body = await readBody(req);
    const targetType = body.target_type === "community_rating" ? "community_rating" : "game";
    const targetId = targetType === "community_rating" ? Number(body.target_id) : found.sub.game_id;
    let reportedRating = null;
    if (targetType === "community_rating") {
      reportedRating = state.communityRatings.find(
        (r) => r.id === targetId && r.game_id === found.sub.game_id && !r.deleted_at,
      ) || null;
      if (!reportedRating) {
        return sendJson(res, 404, { message: "Target review not found.", code: "REPORTED_TARGET_NOT_FOUND" });
      }
      if (reportedRating.user_id === user.id) {
        return sendJson(res, 403, { message: "Cannot report own review.", code: "SELF_REPORT_FORBIDDEN" });
      }
    } else if (found.studio && found.studio.user_id === user.id) {
      return sendJson(res, 403, { message: "Cannot report own game.", code: "COI_OWN_GAME_REPORT_FORBIDDEN" });
    }
    const nowIso = new Date().toISOString();
    const report = {
      id: state.nextReportId++,
      game_id: found.sub.game_id,
      user_id: user.id,
      target_type: targetType,
      target_id: targetId,
      reason_category: body.reason_category || "other",
      description: String(body.description || "").trim(),
      status: "open",
      action_taken: null,
      resolution_notes: null,
      resolved_at: null,
      created_at: nowIso,
      updated_at: nowIso,
      game: {
        id: found.sub.game_id,
        title: found.sub.title,
        slug: found.sub.slug,
        release_status: found.sub.release_status || "released",
      },
      reporter: { id: user.id, full_name: user.full_name, username: user.username },
      resolver: null,
      reported_rating: reportedRating,
    };
    state.communityReports.push(report);
    return sendJson(res, 201, {
      message: "Laporan komunitas berhasil dikirim.",
      data: report,
    });
  }

  if (req.method === "GET" && pathname === "/api/v1/player/activity") {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    const tab = reqUrl.searchParams.get("tab") || "overview";
    const myRatings = state.communityRatings
      .filter((r) => r.user_id === user.id && !r.deleted_at)
      .map((r) => {
        const sub = state.submissions.find((s) => s.game_id === r.game_id);
        return {
          ...r,
          game: sub
            ? { id: sub.game_id, title: sub.title, slug: sub.slug, release_status: "released" }
            : null,
        };
      });
    const myFeedbacks = state.contentFeedbacks.filter((f) => f.user_id === user.id);
    const myReports = state.communityReports
      .filter((rep) => rep.user_id === user.id)
      .map((rep) => {
        if (rep.target_type !== "community_rating") return rep;
        const rating = state.communityRatings.find((r) => r.id === rep.target_id && !r.deleted_at) || null;
        return { ...rep, reported_rating: rating };
      });
    return sendJson(res, 200, {
      message: "Player activity retrieved.",
      data: {
        tab,
        summary: {
          ratings_count: myRatings.length,
          feedbacks_count: myFeedbacks.length,
          reports_count: myReports.length,
        },
        ratings: tab === "overview" || tab === "ratings" ? myRatings : [],
        feedbacks: tab === "overview" || tab === "feedbacks" ? myFeedbacks : [],
        reports: tab === "overview" || tab === "reports" ? myReports : [],
        meta: tab === "overview" ? null : { current_page: 1, last_page: 1, per_page: 10, total: 1 },
      },
    });
  }

  if (req.method === "GET" && pathname === "/api/v1/evaluator/content-feedbacks") {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    if (!hasRole(user, "evaluator")) {
      return sendJson(res, 403, { message: "Evaluator role required.", code: "INSUFFICIENT_ROLE" });
    }
    const status = reqUrl.searchParams.get("status") || "all";
    const search = (reqUrl.searchParams.get("search") || "").trim().toLowerCase();
    const rows = state.contentFeedbacks.filter((f) => {
      if (status !== "all" && f.status !== status) return false;
      if (search && !`${f.game?.title ?? ""} ${f.description}`.toLowerCase().includes(search)) return false;
      return true;
    });
    return sendJson(res, 200, {
      data: rows,
      meta: { current_page: 1, last_page: 1, per_page: 15, total: rows.length },
    });
  }

  const evalFeedbackPatchMatch = pathname.match(/^\/api\/v1\/evaluator\/content-feedbacks\/(\d+)$/);
  if (req.method === "PATCH" && evalFeedbackPatchMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    if (!hasRole(user, "evaluator")) {
      return sendJson(res, 403, { message: "Evaluator role required.", code: "INSUFFICIENT_ROLE" });
    }
    const fb = state.contentFeedbacks.find((f) => f.id === Number(evalFeedbackPatchMatch[1]));
    if (!fb) {
      return sendJson(res, 404, { message: "Feedback not found." });
    }
    const body = await readBody(req);
    const nowIso = new Date().toISOString();
    fb.status = body.status;
    fb.resolution_notes = body.resolution_notes ?? null;
    fb.reviewed_at = nowIso;
    fb.updated_at = nowIso;
    fb.reviewer = { id: user.id, full_name: user.full_name, username: user.username };
    return sendJson(res, 200, {
      message: "Masukan konten berhasil diperbarui.",
      data: fb,
    });
  }

  if (req.method === "GET" && pathname === "/api/v1/admin/reports") {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    if (!hasRole(user, "admin")) {
      return sendJson(res, 403, { message: "Admin role required.", code: "INSUFFICIENT_ROLE" });
    }
    const status = reqUrl.searchParams.get("status") || "all";
    const targetType = reqUrl.searchParams.get("target_type") || "all";
    const search = (reqUrl.searchParams.get("search") || "").trim().toLowerCase();
    const counts = {
      open: state.communityReports.filter((r) => r.status === "open").length,
      in_review: state.communityReports.filter((r) => r.status === "in_review").length,
      resolved: state.communityReports.filter((r) => r.status === "resolved").length,
      dismissed: state.communityReports.filter((r) => r.status === "dismissed").length,
    };
    const rows = state.communityReports
      .filter((r) => {
        if (status !== "all" && r.status !== status) return false;
        if (targetType !== "all" && r.target_type !== targetType) return false;
        if (search && !`${r.game?.title ?? ""} ${r.description}`.toLowerCase().includes(search)) return false;
        return true;
      })
      .map((rep) => {
        if (rep.target_type !== "community_rating") return rep;
        const rating = state.communityRatings.find((r) => r.id === rep.target_id && !r.deleted_at) || null;
        return { ...rep, reported_rating: rating };
      });
    return sendJson(res, 200, {
      data: rows,
      counts,
      meta: { current_page: 1, last_page: 1, per_page: 15, total: rows.length },
    });
  }

  const adminReportPatchMatch = pathname.match(/^\/api\/v1\/admin\/reports\/(\d+)$/);
  if (req.method === "PATCH" && adminReportPatchMatch) {
    const user = resolveBearerUser(req);
    if (!requireActiveVerified(res, user)) return;
    if (!hasRole(user, "admin")) {
      return sendJson(res, 403, { message: "Admin role required.", code: "INSUFFICIENT_ROLE" });
    }
    const rep = state.communityReports.find((r) => r.id === Number(adminReportPatchMatch[1]));
    if (!rep) {
      return sendJson(res, 404, { message: "Report not found." });
    }
    const body = await readBody(req);
    const nowIso = new Date().toISOString();
    rep.status = body.status;
    rep.resolution_notes = body.resolution_notes ?? null;
    rep.updated_at = nowIso;
    if (body.status === "resolved" || body.status === "dismissed") {
      rep.resolved_at = nowIso;
      rep.resolver = { id: user.id, full_name: user.full_name, username: user.username };
    }
    if (body.remove_reported_review === true && rep.target_type === "community_rating") {
      const targetRating = state.communityRatings.find((r) => r.id === rep.target_id);
      if (targetRating) {
        targetRating.deleted_at = nowIso;
      }
      rep.action_taken = "review_removed";
      rep.reported_rating = null;
    } else if (body.action_taken) {
      rep.action_taken = body.action_taken;
    }
    return sendJson(res, 200, {
      message: "Laporan komunitas berhasil diperbarui.",
      data: rep,
    });
  }

  return sendJson(res, 404, { message: "Not Found." });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Mock Laravel API listening on http://127.0.0.1:${PORT}`);
});

function shutdown() {
  server.closeAllConnections?.();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 200).unref();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
