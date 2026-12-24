<?php

namespace Tests\Feature\Api\V1\Community;

use App\Enums\AssetType;
use App\Enums\AssetVisibility;
use App\Enums\ContentSeverity;
use App\Enums\GameReleaseStatus;
use App\Enums\SubmissionStatus;
use App\Enums\VersionUpdateType;
use App\Models\AuditLog;
use App\Models\ClassificationCategory;
use App\Models\ClassificationIndicator;
use App\Models\CommunityRating;
use App\Models\Evaluation;
use App\Models\EvaluationDetail;
use App\Models\Game;
use App\Models\GameAsset;
use App\Models\GameVersion;
use App\Models\Genre;
use App\Models\Platform;
use App\Models\RatingDecision;
use App\Models\Role;
use App\Models\Submission;
use App\Models\User;
use Database\Seeders\MasterClassificationSeeder;
use Database\Seeders\MasterTaxonomySeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class CommunityFeedbackAndModerationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('private');

        $this->seed([
            RoleSeeder::class,
            MasterTaxonomySeeder::class,
            MasterClassificationSeeder::class,
        ]);
    }

    /**
     * @return array{owner: User, evaluator: User, game: Game, version: GameVersion, submission: Submission, indicator: ClassificationIndicator}
     */
    private function createReleasedClassifiedGame(array $overrides = []): array
    {
        $owner = User::factory()->verifiedDeveloper()->create([
            'email' => $overrides['owner_email'] ?? fake()->unique()->safeEmail(),
        ]);
        $studio = $owner->developerProfile()->firstOrFail();
        $evaluator = User::factory()->evaluator()->create();
        $cat13 = ClassificationCategory::query()->where('code', '13+')->firstOrFail();
        $indicator = ClassificationIndicator::query()->where('is_active', true)->orderBy('id')->firstOrFail();

        $game = Game::factory()->released()->create([
            'developer_profile_id' => $studio->id,
            'official_age_category_id' => $cat13->id,
            'title' => $overrides['title'] ?? 'Nusantara Tactical',
            'slug' => $overrides['slug'] ?? 'nusantara-tactical',
        ]);
        $game->genres()->sync([Genre::query()->firstOrFail()->id]);
        $game->platforms()->sync([Platform::query()->firstOrFail()->id]);

        $version = GameVersion::factory()->create([
            'game_id' => $game->id,
            'version_number' => '1.0.0',
            'update_type' => VersionUpdateType::InitialRelease,
            'is_published_version' => true,
            'published_at' => now(),
        ]);

        $submission = Submission::factory()->create([
            'game_version_id' => $version->id,
            'submitted_by' => $owner->id,
            'status' => SubmissionStatus::Approved,
            'submitted_at' => now()->subDay(),
        ]);

        $evaluation = Evaluation::factory()->create([
            'submission_id' => $submission->id,
            'evaluator_id' => $evaluator->id,
            'recommended_category_id' => $cat13->id,
            'completed_at' => now(),
        ]);

        EvaluationDetail::factory()->create([
            'evaluation_id' => $evaluation->id,
            'indicator_id' => $indicator->id,
            'is_present' => true,
            'severity' => ContentSeverity::Mild,
        ]);

        RatingDecision::factory()->create([
            'submission_id' => $submission->id,
            'evaluation_id' => $evaluation->id,
            'decided_by' => $evaluator->id,
            'age_category_id' => $cat13->id,
            'decision' => SubmissionStatus::Approved->value,
        ]);

        GameAsset::factory()->create([
            'submission_id' => $submission->id,
            'uploaded_by' => $owner->id,
            'asset_type' => AssetType::Cover,
            'visibility' => AssetVisibility::Private,
            'storage_key' => "submissions/{$submission->id}/cover.png",
        ]);

        return compact('owner', 'evaluator', 'game', 'version', 'submission', 'indicator');
    }

    public function test_player_can_submit_content_feedback_with_anti_oracle_coi_and_duplicate_pending_guard(): void
    {
        ['owner' => $owner, 'evaluator' => $involvedEvaluator, 'game' => $game, 'indicator' => $indicator] = $this->createReleasedClassifiedGame();

        $player = User::factory()->player()->create();
        $uninvolvedEvaluator = User::factory()->evaluator()->create();
        $admin = User::factory()->admin()->create();
        $playerRole = Role::query()->where('slug', 'player')->firstOrFail();
        $involvedEvaluator->roles()->syncWithoutDetaching([$playerRole->id]);

        $unreleased = Game::factory()->create([
            'slug' => 'secret-unreleased-feedback',
            'release_status' => GameReleaseStatus::Unreleased,
        ]);

        // Unauthenticated
        $this->getJson("/api/v1/games/{$game->slug}/feedback-context")->assertUnauthorized();
        $this->postJson("/api/v1/games/{$game->slug}/content-feedback", [])->assertUnauthorized();

        // Anti-oracle 404 before 403 even for Admin without player role or invalid indicator_id
        $adminToken = $admin->createToken('web')->plainTextToken;
        $this->withToken($adminToken)
            ->postJson("/api/v1/games/{$unreleased->slug}/content-feedback", [
                'feedback_type' => 'missing_indicator',
                'indicator_id' => 999999,
                'description' => 'Harusnya tidak terdeteksi karena game belum rilis.',
            ])
            ->assertNotFound()
            ->assertJsonPath('code', 'PUBLIC_GAME_NOT_FOUND');

        // Admin without player role on released game -> 403 PLAYER_ROLE_REQUIRED
        $this->withToken($adminToken)
            ->postJson("/api/v1/games/{$game->slug}/content-feedback", [
                'feedback_type' => 'missing_indicator',
                'indicator_id' => $indicator->id,
                'description' => 'Indikator kekerasan belum tercantum di halaman detail.',
            ])
            ->assertForbidden()
            ->assertJsonPath('code', 'PLAYER_ROLE_REQUIRED');

        // Owner Developer COI -> 403 COI_SELF_FEEDBACK_FORBIDDEN
        app('auth')->forgetGuards();
        $ownerToken = $owner->createToken('web')->plainTextToken;
        $this->withToken($ownerToken)
            ->postJson("/api/v1/games/{$game->slug}/content-feedback", [
                'feedback_type' => 'understated_severity',
                'indicator_id' => $indicator->id,
                'suggested_severity' => 'moderate',
                'description' => 'Developer tidak boleh mengajukan feedback konten pada gamenya sendiri.',
            ])
            ->assertForbidden()
            ->assertJsonPath('code', 'COI_SELF_FEEDBACK_FORBIDDEN');

        // Involved Evaluator COI -> 403 COI_EVALUATOR_CONFLICT_FORBIDDEN
        app('auth')->forgetGuards();
        $evalToken = $involvedEvaluator->createToken('web')->plainTextToken;
        $this->withToken($evalToken)
            ->postJson("/api/v1/games/{$game->slug}/content-feedback", [
                'feedback_type' => 'overstated_severity',
                'indicator_id' => $indicator->id,
                'suggested_severity' => 'none',
                'description' => 'Evaluator penilai tidak boleh mengajukan feedback komunitas.',
            ])
            ->assertForbidden()
            ->assertJsonPath('code', 'COI_EVALUATOR_CONFLICT_FORBIDDEN');

        // Eligible Player fetches feedback context and submits Content Feedback
        app('auth')->forgetGuards();
        $playerToken = $player->createToken('web')->plainTextToken;
        $this->withToken($playerToken)
            ->getJson("/api/v1/games/{$game->slug}/feedback-context")
            ->assertOk()
            ->assertJsonPath('data.can_submit_feedback', true)
            ->assertJsonPath('data.can_submit_report', true)
            ->assertJsonPath('data.game.slug', $game->slug);

        $createRes = $this->withToken($playerToken)
            ->postJson("/api/v1/games/{$game->slug}/content-feedback", [
                'feedback_type' => 'understated_severity',
                'indicator_id' => $indicator->id,
                'suggested_severity' => 'moderate',
                'description' => 'Pada bab 3 terdapat adegan pertarungan yang lebih intens daripada keterangan ringan.',
                'evidence_note' => 'Muncul pada misi dermaga menit ke-18.',
            ]);

        $createRes->assertCreated()
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.feedback_type', 'understated_severity')
            ->assertJsonPath('data.suggested_severity', 'moderate')
            ->assertJsonPath('data.indicator.id', $indicator->id)
            ->assertJsonPath('data.game.slug', $game->slug);

        $this->assertDatabaseHas('audit_logs', ['action' => 'content_feedback.created']);
        $this->assertDatabaseHas('in_app_notifications', [
            'user_id' => $uninvolvedEvaluator->id,
            'event_type' => 'content_feedback_submitted',
        ]);

        // Duplicate pending feedback on same (game, indicator) -> 409 FEEDBACK_ALREADY_PENDING
        $this->withToken($playerToken)
            ->postJson("/api/v1/games/{$game->slug}/content-feedback", [
                'feedback_type' => 'understated_severity',
                'indicator_id' => $indicator->id,
                'suggested_severity' => 'strong',
                'description' => 'Pengajuan ganda untuk indikator yang masih pending.',
            ])
            ->assertConflict()
            ->assertJsonPath('code', 'FEEDBACK_ALREADY_PENDING');
    }

    public function test_player_can_submit_game_and_review_reports_enforcing_anti_oracle_self_report_and_duplicate_guards(): void
    {
        ['game' => $game] = $this->createReleasedClassifiedGame();
        $otherGameSetup = $this->createReleasedClassifiedGame(['slug' => 'game-lainnya', 'title' => 'Game Lainnya']);

        $reporter = User::factory()->player()->create();
        $author = User::factory()->player()->create();
        $suspendedAuthor = User::factory()->player()->suspended()->create();
        $admin = User::factory()->admin()->create();

        $otherReview = CommunityRating::factory()->create([
            'game_id' => $game->id,
            'user_id' => $author->id,
        ]);
        $ownReview = CommunityRating::factory()->create([
            'game_id' => $game->id,
            'user_id' => $reporter->id,
        ]);
        $foreignReview = CommunityRating::factory()->create([
            'game_id' => $otherGameSetup['game']->id,
            'user_id' => $author->id,
        ]);
        $hiddenSuspendedReview = CommunityRating::factory()->create([
            'game_id' => $game->id,
            'user_id' => $suspendedAuthor->id,
        ]);

        $unreleased = Game::factory()->create([
            'slug' => 'unreleased-oracle-probe',
            'release_status' => GameReleaseStatus::Unreleased,
        ]);

        $token = $reporter->createToken('web')->plainTextToken;

        // Rule 03: Unreleased slug with invalid target_id MUST return 404 PUBLIC_GAME_NOT_FOUND (not 422!)
        $this->withToken($token)
            ->postJson("/api/v1/games/{$unreleased->slug}/reports", [
                'target_type' => 'community_rating',
                'target_id' => 999999,
                'reason_category' => 'spam',
                'description' => 'Probe anti-oracle pada game belum rilis.',
            ])
            ->assertNotFound()
            ->assertJsonPath('code', 'PUBLIC_GAME_NOT_FOUND');

        // Foreign review on another game or suspended author review -> 404 REPORTED_TARGET_NOT_FOUND
        $this->withToken($token)
            ->postJson("/api/v1/games/{$game->slug}/reports", [
                'target_type' => 'community_rating',
                'target_id' => $foreignReview->id,
                'reason_category' => 'spam',
                'description' => 'Ulasan dari game lain tidak boleh ditargetkan.',
            ])
            ->assertNotFound()
            ->assertJsonPath('code', 'REPORTED_TARGET_NOT_FOUND');

        $this->withToken($token)
            ->postJson("/api/v1/games/{$game->slug}/reports", [
                'target_type' => 'community_rating',
                'target_id' => $hiddenSuspendedReview->id,
                'reason_category' => 'spam',
                'description' => 'Ulasan penulis tersuspensi sudah disembunyikan.',
            ])
            ->assertNotFound()
            ->assertJsonPath('code', 'REPORTED_TARGET_NOT_FOUND');

        // Mismatched target_id on game target -> 422
        $this->withToken($token)
            ->postJson("/api/v1/games/{$game->slug}/reports", [
                'target_type' => 'game',
                'target_id' => $otherGameSetup['game']->id,
                'reason_category' => 'misleading_info',
                'description' => 'Target ID tidak sesuai dengan slug game.',
            ])
            ->assertUnprocessable();

        // Self-report on own review -> 403 SELF_REPORT_FORBIDDEN
        $this->withToken($token)
            ->postJson("/api/v1/games/{$game->slug}/reports", [
                'target_type' => 'community_rating',
                'target_id' => $ownReview->id,
                'reason_category' => 'spam',
                'description' => 'Tidak boleh melaporkan ulasan sendiri.',
            ])
            ->assertForbidden()
            ->assertJsonPath('code', 'SELF_REPORT_FORBIDDEN');

        // Report other player's review -> 201 + Admin notification + duplicate 409
        $this->withToken($token)
            ->postJson("/api/v1/games/{$game->slug}/reports", [
                'target_type' => 'community_rating',
                'target_id' => $otherReview->id,
                'reason_category' => 'harassment',
                'description' => 'Ulasan mengandung kata-kata kasar terhadap pemain lain.',
            ])
            ->assertCreated()
            ->assertJsonPath('data.target_type', 'community_rating')
            ->assertJsonPath('data.target_id', $otherReview->id)
            ->assertJsonPath('data.status', 'open')
            ->assertJsonPath('data.reported_rating.id', $otherReview->id);

        $this->assertDatabaseHas('audit_logs', ['action' => 'community_report.created']);
        $this->assertDatabaseHas('in_app_notifications', [
            'user_id' => $admin->id,
            'event_type' => 'community_report_submitted',
        ]);

        // Duplicate open report on same review -> 409 REPORT_ALREADY_OPEN
        $this->withToken($token)
            ->postJson("/api/v1/games/{$game->slug}/reports", [
                'target_type' => 'community_rating',
                'target_id' => $otherReview->id,
                'reason_category' => 'spam',
                'description' => 'Mengirim laporan berulang kali sebelum ditangani.',
            ])
            ->assertConflict()
            ->assertJsonPath('code', 'REPORT_ALREADY_OPEN');

        // Game target report succeeds with target_id omitted (defaults cleanly to game->id)
        $this->withToken($token)
            ->postJson("/api/v1/games/{$game->slug}/reports", [
                'target_type' => 'game',
                'reason_category' => 'inappropriate_content',
                'description' => 'Tautan deskripsi eksternal melanggar standar komunitas.',
            ])
            ->assertCreated()
            ->assertJsonPath('data.target_type', 'game')
            ->assertJsonPath('data.target_id', $game->id)
            ->assertJsonPath('data.reported_rating', null);
    }

    public function test_player_activity_hub_returns_summary_and_scoped_paginated_tabs(): void
    {
        ['game' => $game, 'indicator' => $indicator] = $this->createReleasedClassifiedGame();
        $player = User::factory()->player()->create();
        $otherPlayer = User::factory()->player()->create();

        $playerToken = $player->createToken('web')->plainTextToken;
        $otherToken = $otherPlayer->createToken('web')->plainTextToken;

        $this->withToken($playerToken)
            ->putJson("/api/v1/games/{$game->slug}/community-rating", [
                'gameplay_rating' => 5,
                'visuals_rating' => 4,
                'audio_rating' => 5,
                'story_rating' => 4,
                'value_rating' => 5,
                'review_title' => 'Mantap Jiwa',
                'review_body' => 'Strategi sangat solid dan layak dimainkan.',
            ])
            ->assertOk();

        $this->withToken($playerToken)
            ->postJson("/api/v1/games/{$game->slug}/content-feedback", [
                'feedback_type' => 'missing_indicator',
                'indicator_id' => $indicator->id,
                'description' => 'Ada efek kilatan cepat pada peta malam.',
            ])
            ->assertCreated();

        $this->withToken($playerToken)
            ->postJson("/api/v1/games/{$game->slug}/reports", [
                'target_type' => 'game',
                'reason_category' => 'misleading_info',
                'description' => 'Keterangan mode multipemain tidak sinkron.',
            ])
            ->assertCreated();

        // Other player adds activity that must NOT bleed into $player's hub
        app('auth')->forgetGuards();
        $this->withToken($otherToken)
            ->postJson("/api/v1/games/{$game->slug}/reports", [
                'target_type' => 'game',
                'reason_category' => 'spam',
                'description' => 'Laporan milik pengguna lain.',
            ])
            ->assertCreated();

        app('auth')->forgetGuards();
        $this->withToken($playerToken)
            ->getJson('/api/v1/player/activity?tab=overview')
            ->assertOk()
            ->assertJsonPath('data.summary.ratings_count', 1)
            ->assertJsonPath('data.summary.feedbacks_count', 1)
            ->assertJsonPath('data.summary.reports_count', 1)
            ->assertJsonPath('data.ratings.0.game.slug', $game->slug)
            ->assertJsonCount(1, 'data.feedbacks')
            ->assertJsonCount(1, 'data.reports');

        $this->withToken($playerToken)
            ->getJson('/api/v1/player/activity?tab=feedbacks&per_page=1')
            ->assertOk()
            ->assertJsonPath('data.tab', 'feedbacks')
            ->assertJsonPath('data.meta.total', 1)
            ->assertJsonCount(1, 'data.feedbacks')
            ->assertJsonCount(0, 'data.ratings');
    }

    public function test_evaluator_content_feedback_queue_filters_coi_and_enforces_state_machine_transitions(): void
    {
        ['owner' => $owner, 'game' => $game, 'indicator' => $indicator] = $this->createReleasedClassifiedGame();
        $otherGameSetup = $this->createReleasedClassifiedGame(['slug' => 'game-studio-b', 'title' => 'Game Studio B']);

        $player = User::factory()->player()->create();
        $multiRoleEval = User::factory()->evaluator()->create();
        $playerRole = Role::query()->where('slug', 'player')->firstOrFail();
        $evalRole = Role::query()->where('slug', 'evaluator')->firstOrFail();
        $multiRoleEval->roles()->syncWithoutDetaching([$playerRole->id]);
        $owner->roles()->syncWithoutDetaching([$evalRole->id]);

        // Player submits feedback on $game -> visible to $multiRoleEval
        $playerToken = $player->createToken('web')->plainTextToken;
        $fbRes = $this->withToken($playerToken)
            ->postJson("/api/v1/games/{$game->slug}/content-feedback", [
                'feedback_type' => 'missing_indicator',
                'indicator_id' => $indicator->id,
                'description' => 'Terdapat adegan dialog sensitif di chapter 2.',
            ])
            ->assertCreated();
        $feedbackId = (int) $fbRes->json('data.id');

        // Multi-role Evaluator submits feedback on Game Studio B as Player -> must be excluded from own Evaluator queue/review!
        app('auth')->forgetGuards();
        $evalToken = $multiRoleEval->createToken('web')->plainTextToken;
        $selfAuthoredRes = $this->withToken($evalToken)
            ->postJson("/api/v1/games/{$otherGameSetup['game']->slug}/content-feedback", [
                'feedback_type' => 'age_category_mismatch',
                'description' => 'Feedback yang dikirim sendiri sebagai player.',
            ])
            ->assertCreated();
        $selfFeedbackId = (int) $selfAuthoredRes->json('data.id');

        // Non-evaluator blocked
        app('auth')->forgetGuards();
        $this->withToken($playerToken)
            ->getJson('/api/v1/evaluator/content-feedbacks')
            ->assertForbidden();

        // Owner-evaluator does NOT see feedback on own game in queue and cannot PATCH it
        app('auth')->forgetGuards();
        $ownerToken = $owner->createToken('web')->plainTextToken;
        $this->withToken($ownerToken)
            ->getJson('/api/v1/evaluator/content-feedbacks')
            ->assertOk()
            ->assertJsonMissing(['id' => $feedbackId]);

        $this->withToken($ownerToken)
            ->patchJson("/api/v1/evaluator/content-feedbacks/{$feedbackId}", [
                'status' => 'dismissed',
                'resolution_notes' => 'Mencoba menutup laporan pada game studio sendiri.',
            ])
            ->assertForbidden()
            ->assertJsonPath('code', 'COI_SELF_REVIEW_FORBIDDEN');

        // Multi-role Evaluator sees player's feedback on Game A, NOT self-authored feedback on Game B
        app('auth')->forgetGuards();
        $this->withToken($evalToken)
            ->getJson('/api/v1/evaluator/content-feedbacks')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $feedbackId);

        $this->withToken($evalToken)
            ->patchJson("/api/v1/evaluator/content-feedbacks/{$selfFeedbackId}", [
                'status' => 'actioned',
                'resolution_notes' => 'Mencoba meninjau feedback buatan sendiri.',
            ])
            ->assertForbidden()
            ->assertJsonPath('code', 'COI_SELF_REVIEW_FORBIDDEN');

        // Valid transition: pending -> reviewed, then missing notes on actioned -> 422, then reviewed -> actioned
        $this->withToken($evalToken)
            ->patchJson("/api/v1/evaluator/content-feedbacks/{$feedbackId}", [
                'status' => 'reviewed',
                'resolution_notes' => 'Sedang memeriksa cuplikan chapter 2.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'reviewed');

        $this->withToken($evalToken)
            ->patchJson("/api/v1/evaluator/content-feedbacks/{$feedbackId}", [
                'status' => 'actioned',
                'resolution_notes' => 'abc',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['resolution_notes']);

        $this->withToken($evalToken)
            ->patchJson("/api/v1/evaluator/content-feedbacks/{$feedbackId}", [
                'status' => 'actioned',
                'resolution_notes' => 'Ditindaklanjuti untuk revisi evaluasi versi berikutnya.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'actioned')
            ->assertJsonPath('data.reviewer.id', $multiRoleEval->id);

        $this->assertDatabaseHas('audit_logs', ['action' => 'content_feedback.reviewed']);
        $this->assertDatabaseHas('in_app_notifications', [
            'user_id' => $player->id,
            'event_type' => 'content_feedback_updated',
        ]);

        // Terminal lock -> 409 FEEDBACK_ALREADY_CLOSED
        $this->withToken($evalToken)
            ->patchJson("/api/v1/evaluator/content-feedbacks/{$feedbackId}", [
                'status' => 'dismissed',
                'resolution_notes' => 'Mencoba ubah status final.',
            ])
            ->assertConflict()
            ->assertJsonPath('code', 'FEEDBACK_ALREADY_CLOSED');
    }

    public function test_admin_moderation_queue_resolves_reports_soft_deletes_review_atomically_and_blocks_self_moderation(): void
    {
        ['game' => $game] = $this->createReleasedClassifiedGame();

        $reporter = User::factory()->player()->create();
        $author = User::factory()->player()->create();
        $admin = User::factory()->admin()->create();
        $playerRole = Role::query()->where('slug', 'player')->firstOrFail();
        $admin->roles()->syncWithoutDetaching([$playerRole->id]);

        $abusiveReview = CommunityRating::factory()->create([
            'game_id' => $game->id,
            'user_id' => $author->id,
            'review_title' => 'Spam Iklan',
            'review_body' => 'Kunjungi situs promosi spam sekarang juga.',
        ]);

        $reporterToken = $reporter->createToken('web')->plainTextToken;
        $reviewReportRes = $this->withToken($reporterToken)
            ->postJson("/api/v1/games/{$game->slug}/reports", [
                'target_type' => 'community_rating',
                'target_id' => $abusiveReview->id,
                'reason_category' => 'spam',
                'description' => 'Ulasan berisi promosi iklan spam.',
            ])
            ->assertCreated();
        $reviewReportId = (int) $reviewReportRes->json('data.id');

        $gameReportRes = $this->withToken($reporterToken)
            ->postJson("/api/v1/games/{$game->slug}/reports", [
                'target_type' => 'game',
                'reason_category' => 'misleading_info',
                'description' => 'Deskripsi rilis perlu diperbaiki.',
            ])
            ->assertCreated();
        $gameReportId = (int) $gameReportRes->json('data.id');

        // Multi-role Admin submits a report as Player -> blocked from self-moderating that report!
        app('auth')->forgetGuards();
        $adminToken = $admin->createToken('web')->plainTextToken;
        $selfAdminReportRes = $this->withToken($adminToken)
            ->postJson("/api/v1/games/{$game->slug}/reports", [
                'target_type' => 'game',
                'reason_category' => 'other',
                'description' => 'Laporan yang dibuat sendiri oleh admin multi-role.',
            ])
            ->assertCreated();
        $selfAdminReportId = (int) $selfAdminReportRes->json('data.id');

        // Non-admin blocked
        app('auth')->forgetGuards();
        $this->withToken($reporterToken)
            ->getJson('/api/v1/admin/reports')
            ->assertForbidden();

        // Admin lists queue safely with strict reported_rating isolation (game report -> null reported_rating)
        app('auth')->forgetGuards();
        $listRes = $this->withToken($adminToken)
            ->getJson('/api/v1/admin/reports?status=all')
            ->assertOk()
            ->assertJsonPath('counts.open', 3);

        $items = collect($listRes->json('data'));
        $gameRow = $items->firstWhere('id', $gameReportId);
        $reviewRow = $items->firstWhere('id', $reviewReportId);
        $this->assertNull($gameRow['reported_rating']);
        $this->assertSame($abusiveReview->id, $reviewRow['reported_rating']['id']);

        // Self-moderation blocked
        $this->withToken($adminToken)
            ->patchJson("/api/v1/admin/reports/{$selfAdminReportId}", [
                'status' => 'resolved',
                'resolution_notes' => 'Menyetujui laporan buatan sendiri.',
            ])
            ->assertForbidden()
            ->assertJsonPath('code', 'COI_SELF_MODERATION_FORBIDDEN');

        // remove_reported_review on game report -> 422
        $this->withToken($adminToken)
            ->patchJson("/api/v1/admin/reports/{$gameReportId}", [
                'status' => 'resolved',
                'resolution_notes' => 'Tidak boleh set hapus review pada target game.',
                'remove_reported_review' => true,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['remove_reported_review']);

        // Resolve review report + atomic soft-delete of CommunityRating (RULE-11) & AuditLog (RULE-12)
        $this->withToken($adminToken)
            ->patchJson("/api/v1/admin/reports/{$reviewReportId}", [
                'status' => 'resolved',
                'resolution_notes' => 'Ulasan spam telah dihapus dari publik.',
                'remove_reported_review' => true,
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'resolved')
            ->assertJsonPath('data.action_taken', 'review_removed')
            ->assertJsonPath('data.resolver.id', $admin->id);

        $this->assertSoftDeleted('community_ratings', ['id' => $abusiveReview->id]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'community_rating.moderated_deleted']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'community_report.updated']);
        $this->assertDatabaseHas('in_app_notifications', [
            'user_id' => $reporter->id,
            'event_type' => 'community_report_resolved',
        ]);
        $this->assertDatabaseHas('in_app_notifications', [
            'user_id' => $author->id,
            'event_type' => 'community_rating_moderated',
        ]);

        // Terminal lock -> 409 REPORT_ALREADY_CLOSED
        $this->withToken($adminToken)
            ->patchJson("/api/v1/admin/reports/{$reviewReportId}", [
                'status' => 'dismissed',
                'resolution_notes' => 'Mencoba ubah status laporan final.',
            ])
            ->assertConflict()
            ->assertJsonPath('code', 'REPORT_ALREADY_CLOSED');

        // Moderated review author CANNOT self-restore via PUT /community-rating
        app('auth')->forgetGuards();
        $authorToken = $author->createToken('web')->plainTextToken;
        $this->withToken($authorToken)
            ->putJson("/api/v1/games/{$game->slug}/community-rating", [
                'gameplay_rating' => 5,
                'visuals_rating' => 5,
                'audio_rating' => 5,
                'story_rating' => 5,
                'value_rating' => 5,
            ])
            ->assertForbidden()
            ->assertJsonPath('code', 'MODERATED_RATING_RESTORE_FORBIDDEN');

        // In-review keeps resolved_at null; contradicting action_taken returns 422
        app('auth')->forgetGuards();
        $this->withToken($adminToken)
            ->patchJson("/api/v1/admin/reports/{$gameReportId}", [
                'status' => 'in_review',
                'action_taken' => 'warning_issued',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['action_taken']);

        $this->withToken($adminToken)
            ->patchJson("/api/v1/admin/reports/{$gameReportId}", [
                'status' => 'in_review',
                'resolution_notes' => 'Sedang verifikasi bukti deskripsi rilis.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'in_review')
            ->assertJsonPath('data.resolved_at', null);

        // Reporter's /player/activity redacts moderated deleted review (reported_rating === null)
        app('auth')->forgetGuards();
        $activityReports = $this->withToken($reporterToken)
            ->getJson('/api/v1/player/activity?tab=reports')
            ->assertOk()
            ->json('data.reports');
        $moderatedItem = collect($activityReports)->firstWhere('id', $reviewReportId);
        $this->assertNotNull($moderatedItem);
        $this->assertNull($moderatedItem['reported_rating']);
    }
}
