<?php

namespace Tests\Feature\Api\V1\Public;

use App\Enums\AccountStatus;
use App\Enums\AssetType;
use App\Enums\AssetVisibility;
use App\Enums\ContentSeverity;
use App\Enums\GameReleaseStatus;
use App\Enums\SubmissionStatus;
use App\Enums\VersionUpdateType;
use App\Models\AiResult;
use App\Models\AuditLog;
use App\Models\ClassificationCategory;
use App\Models\ClassificationIndicator;
use App\Models\Evaluation;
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

class PublicGameDetailAndRatingTest extends TestCase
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
     * @return array{owner: User, evaluator: User, game: Game, version: GameVersion, submission: Submission}
     */
    private function createClassifiedReleasedGameWithEvaluation(array $overrides = []): array
    {
        $owner = User::factory()->verifiedDeveloper()->create([
            'email' => $overrides['owner_email'] ?? fake()->unique()->safeEmail(),
        ]);
        $studio = $owner->developerProfile()->firstOrFail();
        $evaluator = User::factory()->evaluator()->create();
        $cat13 = ClassificationCategory::query()->where('code', $overrides['age_code'] ?? '13+')->firstOrFail();
        $cat7 = ClassificationCategory::query()->where('code', '7+')->firstOrFail();
        $indicator = ClassificationIndicator::query()->where('is_active', true)->orderBy('id')->firstOrFail();

        $game = Game::factory()->released()->create([
            'developer_profile_id' => $studio->id,
            'official_age_category_id' => $cat13->id,
            'title' => $overrides['title'] ?? 'Legenda Samudra Nusantara',
            'slug' => $overrides['slug'] ?? 'legenda-samudra-nusantara',
        ]);
        $game->genres()->sync([Genre::query()->firstOrFail()->id]);
        $game->platforms()->sync([Platform::query()->firstOrFail()->id]);

        $version = GameVersion::factory()->create([
            'game_id' => $game->id,
            'version_number' => '1.0.0',
            'update_type' => VersionUpdateType::InitialRelease,
            'changelog' => 'Rilis publik v1.0.0.',
            'is_published_version' => true,
            'published_at' => now()->subDay(),
        ]);

        $submission = Submission::factory()->create([
            'game_version_id' => $version->id,
            'submitted_by' => $owner->id,
            'attempt_number' => 1,
            'status' => SubmissionStatus::Approved,
            'submitted_at' => now()->subDays(2),
        ]);

        // Internal AI Result (MUST NEVER leak in public detail endpoint RULE-01)
        AiResult::factory()->create([
            'submission_id' => $submission->id,
            'recommended_category_id' => $cat7->id,
            'recommended_age_code' => '7+',
            'uncertainty_notes' => 'INTERNAL AI SECRET REASONING',
        ]);

        $evaluation = Evaluation::factory()->create([
            'submission_id' => $submission->id,
            'evaluator_id' => $evaluator->id,
            'recommended_category_id' => $cat13->id,
            'completed_at' => now()->subDay(),
        ]);

        $evaluation->details()->create([
            'indicator_id' => $indicator->id,
            'is_present' => true,
            'severity' => ContentSeverity::Mild->value,
            'evaluator_notes' => 'INTERNAL EVALUATOR NOTE DO NOT EXPOSE',
        ]);

        RatingDecision::factory()->create([
            'submission_id' => $submission->id,
            'evaluation_id' => $evaluation->id,
            'decided_by' => $evaluator->id,
            'decision' => 'approved',
            'age_category_id' => $cat13->id,
            'decision_reason' => 'Sesuai kategori 13+.',
        ]);

        Storage::disk('private')->put("submissions/{$submission->id}/cover.png", 'cover-bytes');
        Storage::disk('private')->put("submissions/{$submission->id}/shot1.png", 'shot-bytes');

        GameAsset::factory()->create([
            'submission_id' => $submission->id,
            'uploaded_by' => $owner->id,
            'asset_type' => AssetType::Cover,
            'visibility' => AssetVisibility::Private,
            'storage_key' => "submissions/{$submission->id}/cover.png",
            'sort_order' => 0,
        ]);
        GameAsset::factory()->create([
            'submission_id' => $submission->id,
            'uploaded_by' => $owner->id,
            'asset_type' => AssetType::Screenshot,
            'visibility' => AssetVisibility::Private,
            'storage_key' => "submissions/{$submission->id}/shot1.png",
            'sort_order' => 1,
        ]);
        GameAsset::factory()->create([
            'submission_id' => $submission->id,
            'uploaded_by' => $owner->id,
            'asset_type' => AssetType::GameplayVideo,
            'visibility' => AssetVisibility::Private,
            'storage_key' => "submissions/{$submission->id}/vid.mp4",
            'mime_type' => 'video/mp4',
            'original_filename' => 'vid.mp4',
            'sort_order' => 2,
        ]);

        return compact('owner', 'evaluator', 'game', 'version', 'submission');
    }

    public function test_public_game_detail_isolates_official_vs_ai_vs_pending_v2_and_blocks_unreleased_games(): void
    {
        ['owner' => $owner, 'game' => $game] = $this->createClassifiedReleasedGameWithEvaluation();

        // Pending v2.0 should NEVER leak into screenshots, version_history, or official indicators
        $v2 = GameVersion::factory()->create([
            'game_id' => $game->id,
            'version_number' => '2.0.0',
            'changelog' => 'SECRET V2 CHANGELOG',
            'is_published_version' => false,
        ]);
        $v2Sub = Submission::factory()->create([
            'game_version_id' => $v2->id,
            'submitted_by' => $owner->id,
            'status' => SubmissionStatus::UnderEvaluation,
        ]);
        GameAsset::factory()->create([
            'submission_id' => $v2Sub->id,
            'asset_type' => AssetType::Screenshot,
            'storage_key' => "submissions/{$v2Sub->id}/v2-secret.png",
        ]);

        // Unreleased game must return identical 404 anti-oracle
        $unreleased = Game::factory()->create([
            'slug' => 'secret-unreleased-game',
            'release_status' => GameReleaseStatus::Unreleased,
            'official_age_category_id' => $game->official_age_category_id,
        ]);

        $res = $this->getJson("/api/v1/public/games/{$game->slug}");
        $res->assertOk()
            ->assertJsonPath('data.slug', $game->slug)
            ->assertJsonPath('data.official_age_category.code', '13+')
            ->assertJsonPath('data.published_version.version_number', '1.0.0')
            ->assertJsonCount(1, 'data.screenshots')
            ->assertJsonCount(1, 'data.version_history')
            ->assertJsonCount(1, 'data.official_content_indicators')
            ->assertJsonPath('data.community_rating_summary.total_ratings', 0)
            ->assertJsonPath('data.community_rating_summary.overall_average', null)
            ->assertJsonPath('data.community_rating_summary.distribution.5', 0)
            ->assertJsonMissingPath('data.ai_result')
            ->assertJsonMissingPath('data.studio.contact_email')
            ->assertJsonMissingPath('data.studio.user_id')
            ->assertJsonMissingPath('data.official_content_indicators.0.evaluator_notes');

        $rawContent = $res->getContent();
        $this->assertIsString($rawContent);
        $this->assertStringNotContainsString('INTERNAL AI SECRET REASONING', $rawContent);
        $this->assertStringNotContainsString('INTERNAL EVALUATOR NOTE DO NOT EXPOSE', $rawContent);
        $this->assertStringNotContainsString('SECRET V2 CHANGELOG', $rawContent);

        $missingRes = $this->getJson('/api/v1/public/games/non-existent-slug')->assertNotFound();
        $unreleasedRes = $this->getJson("/api/v1/public/games/{$unreleased->slug}")->assertNotFound();
        $this->assertSame($missingRes->json(), $unreleasedRes->json());
        $missingRes->assertJsonPath('code', 'PUBLIC_GAME_NOT_FOUND');
    }

    public function test_player_can_create_update_and_soft_delete_one_community_rating_with_audit_logs_and_summary(): void
    {
        ['game' => $game] = $this->createClassifiedReleasedGameWithEvaluation();

        $player1 = User::factory()->player()->create(['profile_picture' => 'javascript:alert(1)']);
        $player2 = User::factory()->player()->create(['profile_picture' => 'https://cdn.example.com/avatar.png']);

        // Unauthenticated cannot access /me or PUT/DELETE
        $this->getJson("/api/v1/games/{$game->slug}/community-rating/me")->assertUnauthorized();
        $this->putJson("/api/v1/games/{$game->slug}/community-rating", [])->assertUnauthorized();

        $token1 = $player1->createToken('web')->plainTextToken;
        $this->withToken($token1)
            ->getJson("/api/v1/games/{$game->slug}/community-rating/me")
            ->assertOk()
            ->assertJsonPath('data.can_rate', true)
            ->assertJsonPath('data.rating', null);

        // Create rating + written review (5+4+5+4+5 = 23 / 5 = 4.6)
        $createRes = $this->withToken($token1)
            ->putJson("/api/v1/games/{$game->slug}/community-rating", [
                'gameplay_rating' => 5,
                'visuals_rating' => 4,
                'audio_rating' => 5,
                'story_rating' => 4,
                'value_rating' => 5,
                'review_title' => 'Pengalaman Epik',
                'review_body' => 'Alur cerita sangat seru dan visualnya memukau.',
            ]);

        $createRes->assertOk()
            ->assertJsonPath('data.rating.overall_rating', 4.6)
            ->assertJsonPath('data.rating.reviewer.profile_picture', null)
            ->assertJsonMissingPath('data.rating.reviewer.email')
            ->assertJsonPath('data.summary.total_ratings', 1)
            ->assertJsonPath('data.summary.overall_average', 4.6)
            ->assertJsonPath('data.summary.distribution.5', 1);

        // Update SAME user rating (1 per game rule -> still total_ratings = 1)
        $this->withToken($token1)
            ->putJson("/api/v1/games/{$game->slug}/community-rating", [
                'gameplay_rating' => 3,
                'visuals_rating' => 3,
                'audio_rating' => 3,
                'story_rating' => 3,
                'value_rating' => 3,
                'review_title' => 'Revisi Ulasan',
                'review_body' => 'Setelah tamat ternyata cukup standar saja.',
            ])
            ->assertOk()
            ->assertJsonPath('data.rating.overall_rating', 3)
            ->assertJsonPath('data.summary.total_ratings', 1)
            ->assertJsonPath('data.summary.distribution.3', 1)
            ->assertJsonPath('data.summary.distribution.5', 0);

        // Second player adds 5-star rating without review text
        app('auth')->forgetGuards();
        $token2 = $player2->createToken('web')->plainTextToken;
        $this->withToken($token2)
            ->putJson("/api/v1/games/{$game->slug}/community-rating", [
                'gameplay_rating' => 5,
                'visuals_rating' => 5,
                'audio_rating' => 5,
                'story_rating' => 5,
                'value_rating' => 5,
            ])
            ->assertOk()
            ->assertJsonPath('data.rating.reviewer.profile_picture', 'https://cdn.example.com/avatar.png')
            ->assertJsonPath('data.summary.total_ratings', 2)
            ->assertJsonPath('data.summary.overall_average', 4);

        // Check public reviews endpoint & ?has_review=true filter
        $this->getJson("/api/v1/public/games/{$game->slug}/reviews")
            ->assertOk()
            ->assertJsonPath('meta.total', 2)
            ->assertJsonMissingPath('data.0.reviewer.email');

        $this->getJson("/api/v1/public/games/{$game->slug}/reviews?has_review=true")
            ->assertOk()
            ->assertJsonPath('meta.total', 1);

        // Soft-delete player1 rating and then restore via PUT (must not fail unique constraint!)
        app('auth')->forgetGuards();
        $this->withToken($token1)
            ->deleteJson("/api/v1/games/{$game->slug}/community-rating")
            ->assertOk()
            ->assertJsonPath('data.summary.total_ratings', 1);

        $this->withToken($token1)
            ->putJson("/api/v1/games/{$game->slug}/community-rating", [
                'gameplay_rating' => 4,
                'visuals_rating' => 4,
                'audio_rating' => 4,
                'story_rating' => 4,
                'value_rating' => 4,
            ])
            ->assertOk()
            ->assertJsonPath('data.summary.total_ratings', 2);

        $this->assertDatabaseHas('audit_logs', ['action' => 'community_rating.created']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'community_rating.updated']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'community_rating.deleted']);
        $this->assertSame(2, AuditLog::query()->where('action', 'community_rating.updated')->count());

        // Suspending player2 must immediately exclude their rating from public summary & reviews
        $player2->forceFill(['account_status' => AccountStatus::Suspended])->save();
        $this->getJson("/api/v1/public/games/{$game->slug}")
            ->assertOk()
            ->assertJsonPath('data.community_rating_summary.total_ratings', 1)
            ->assertJsonPath('data.community_rating_summary.overall_average', 4);
        $this->getJson("/api/v1/public/games/{$game->slug}/reviews")
            ->assertOk()
            ->assertJsonPath('meta.total', 1);
    }

    public function test_coi_guard_blocks_owner_developer_and_involved_evaluator_including_soft_deleted_history(): void
    {
        ['owner' => $owner, 'evaluator' => $evaluator, 'game' => $game] = $this->createClassifiedReleasedGameWithEvaluation();

        // Attach player role to evaluator (multi-role user!) so COI blocks specifically via evaluator conflict
        $playerRole = Role::query()->where('slug', 'player')->firstOrFail();
        $evaluator->roles()->syncWithoutDetaching([$playerRole->id]);

        // Uninvolved evaluator WITH player role CAN rate this game, unless they had even a soft-deleted evaluation/decision
        $otherEvaluator = User::factory()->evaluator()->create();
        $otherEvaluator->roles()->syncWithoutDetaching([$playerRole->id]);

        $historicalEvaluator = User::factory()->evaluator()->create();
        $historicalEvaluator->roles()->syncWithoutDetaching([$playerRole->id]);
        $v2ForHistory = GameVersion::factory()->create(['game_id' => $game->id, 'version_number' => '1.1.0']);
        $v2SubForHistory = Submission::factory()->create(['game_version_id' => $v2ForHistory->id, 'submitted_by' => $owner->id]);
        // Soft-deleting the submission (which has SoftDeletes) must still block evaluator COI
        $deletedEval = Evaluation::factory()->create([
            'submission_id' => $v2SubForHistory->id,
            'evaluator_id' => $historicalEvaluator->id,
        ]);
        $v2SubForHistory->delete();

        // Admin WITHOUT player role gets PLAYER_ROLE_REQUIRED
        $admin = User::factory()->admin()->create();

        // Owner Developer blocked (COI_SELF_RATING_FORBIDDEN)
        $ownerToken = $owner->createToken('web')->plainTextToken;
        $this->withToken($ownerToken)
            ->getJson("/api/v1/games/{$game->slug}/community-rating/me")
            ->assertOk()
            ->assertJsonPath('data.can_rate', false)
            ->assertJsonPath('data.conflict_code', 'COI_SELF_RATING_FORBIDDEN');

        $this->withToken($ownerToken)
            ->putJson("/api/v1/games/{$game->slug}/community-rating", [
                'gameplay_rating' => 5,
                'visuals_rating' => 5,
                'audio_rating' => 5,
                'story_rating' => 5,
                'value_rating' => 5,
            ])
            ->assertForbidden()
            ->assertJsonPath('code', 'COI_SELF_RATING_FORBIDDEN');

        // Involved Evaluator blocked (COI_EVALUATOR_CONFLICT_FORBIDDEN)
        app('auth')->forgetGuards();
        $evalToken = $evaluator->createToken('web')->plainTextToken;
        $this->withToken($evalToken)
            ->getJson("/api/v1/games/{$game->slug}/community-rating/me")
            ->assertOk()
            ->assertJsonPath('data.can_rate', false)
            ->assertJsonPath('data.conflict_code', 'COI_EVALUATOR_CONFLICT_FORBIDDEN');

        $this->withToken($evalToken)
            ->putJson("/api/v1/games/{$game->slug}/community-rating", [
                'gameplay_rating' => 5,
                'visuals_rating' => 5,
                'audio_rating' => 5,
                'story_rating' => 5,
                'value_rating' => 5,
            ])
            ->assertForbidden()
            ->assertJsonPath('code', 'COI_EVALUATOR_CONFLICT_FORBIDDEN');

        // Uninvolved multi-role Evaluator CAN rate
        app('auth')->forgetGuards();
        $otherEvalToken = $otherEvaluator->createToken('web')->plainTextToken;
        $this->withToken($otherEvalToken)
            ->putJson("/api/v1/games/{$game->slug}/community-rating", [
                'gameplay_rating' => 4,
                'visuals_rating' => 4,
                'audio_rating' => 4,
                'story_rating' => 4,
                'value_rating' => 4,
            ])
            ->assertOk();

        // Admin without player role gets PLAYER_ROLE_REQUIRED
        app('auth')->forgetGuards();
        $adminToken = $admin->createToken('web')->plainTextToken;
        $this->withToken($adminToken)
            ->putJson("/api/v1/games/{$game->slug}/community-rating", [
                'gameplay_rating' => 5,
                'visuals_rating' => 5,
                'audio_rating' => 5,
                'story_rating' => 5,
                'value_rating' => 5,
            ])
            ->assertForbidden()
            ->assertJsonPath('code', 'PLAYER_ROLE_REQUIRED');

        // Historical evaluator with ONLY soft-deleted evaluation must still be blocked by COI
        app('auth')->forgetGuards();
        $histToken = $historicalEvaluator->createToken('web')->plainTextToken;
        $this->withToken($histToken)
            ->putJson("/api/v1/games/{$game->slug}/community-rating", [
                'gameplay_rating' => 5,
                'visuals_rating' => 5,
                'audio_rating' => 5,
                'story_rating' => 5,
                'value_rating' => 5,
            ])
            ->assertForbidden()
            ->assertJsonPath('code', 'COI_EVALUATOR_CONFLICT_FORBIDDEN');

        // Anti-oracle on unreleased game for authenticated actor returns 404 (not 403!)
        $unreleased = Game::factory()->create(['slug' => 'hidden-unreleased']);
        $this->withToken($adminToken)
            ->getJson("/api/v1/games/{$unreleased->slug}/community-rating/me")
            ->assertNotFound()
            ->assertJsonPath('code', 'PUBLIC_GAME_NOT_FOUND');
    }

    public function test_rating_validation_sorting_missing_delete_and_additional_coi_paths(): void
    {
        ['game' => $game, 'submission' => $submission] = $this->createClassifiedReleasedGameWithEvaluation();

        $playerA = User::factory()->player()->create();
        $playerB = User::factory()->player()->create();
        $deciderOnly = User::factory()->evaluator()->create();
        $submitterOnly = User::factory()->verifiedDeveloper()->create();

        $playerRole = Role::query()->where('slug', 'player')->firstOrFail();
        $deciderOnly->roles()->syncWithoutDetaching([$playerRole->id]);
        $submitterOnly->roles()->syncWithoutDetaching([$playerRole->id]);

        // Separate submitter & decider rows on another version
        $v2 = GameVersion::factory()->create(['game_id' => $game->id, 'version_number' => '1.2.0']);
        $v2Sub = Submission::factory()->create([
            'game_version_id' => $v2->id,
            'submitted_by' => $submitterOnly->id,
        ]);
        RatingDecision::factory()->create([
            'submission_id' => $v2Sub->id,
            'evaluation_id' => $submission->evaluation->id,
            'decided_by' => $deciderOnly->id,
        ]);

        // Submitter distinct from studio owner gets COI_SELF_RATING_FORBIDDEN
        $submitterToken = $submitterOnly->createToken('web')->plainTextToken;
        $this->withToken($submitterToken)
            ->putJson("/api/v1/games/{$game->slug}/community-rating", [
                'gameplay_rating' => 5,
                'visuals_rating' => 5,
                'audio_rating' => 5,
                'story_rating' => 5,
                'value_rating' => 5,
            ])
            ->assertForbidden()
            ->assertJsonPath('code', 'COI_SELF_RATING_FORBIDDEN');

        // RatingDecision decider without Evaluation row gets COI_EVALUATOR_CONFLICT_FORBIDDEN
        app('auth')->forgetGuards();
        $deciderToken = $deciderOnly->createToken('web')->plainTextToken;
        $this->withToken($deciderToken)
            ->putJson("/api/v1/games/{$game->slug}/community-rating", [
                'gameplay_rating' => 5,
                'visuals_rating' => 5,
                'audio_rating' => 5,
                'story_rating' => 5,
                'value_rating' => 5,
            ])
            ->assertForbidden()
            ->assertJsonPath('code', 'COI_EVALUATOR_CONFLICT_FORBIDDEN');

        // Validation: missing/out-of-range score, review_title without review_body, whitespace review_body
        app('auth')->forgetGuards();
        $tokenA = $playerA->createToken('web')->plainTextToken;
        $this->withToken($tokenA)
            ->putJson("/api/v1/games/{$game->slug}/community-rating", [
                'gameplay_rating' => 6,
                'visuals_rating' => 0,
                'audio_rating' => 3,
                'story_rating' => 3,
                'value_rating' => 3,
                'review_title' => 'Tanpa isi',
                'review_body' => '   ',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['gameplay_rating', 'visuals_rating', 'review_body']);

        // DELETE when user has no active rating returns 404 COMMUNITY_RATING_NOT_FOUND
        $this->withToken($tokenA)
            ->deleteJson("/api/v1/games/{$game->slug}/community-rating")
            ->assertNotFound()
            ->assertJsonPath('code', 'COMMUNITY_RATING_NOT_FOUND');

        // Create two ratings (playerA overall=2.0, playerB overall=5.0) & verify sort=highest / lowest + per_page
        $this->withToken($tokenA)
            ->putJson("/api/v1/games/{$game->slug}/community-rating", [
                'gameplay_rating' => 2,
                'visuals_rating' => 2,
                'audio_rating' => 2,
                'story_rating' => 2,
                'value_rating' => 2,
            ])
            ->assertOk();

        app('auth')->forgetGuards();
        $tokenB = $playerB->createToken('web')->plainTextToken;
        $this->withToken($tokenB)
            ->putJson("/api/v1/games/{$game->slug}/community-rating", [
                'gameplay_rating' => 5,
                'visuals_rating' => 5,
                'audio_rating' => 5,
                'story_rating' => 5,
                'value_rating' => 5,
            ])
            ->assertOk();

        $this->getJson("/api/v1/public/games/{$game->slug}/reviews?sort=highest&per_page=1")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.overall_rating', 5)
            ->assertJsonPath('meta.total', 2);

        $this->getJson("/api/v1/public/games/{$game->slug}/reviews?sort=lowest&per_page=1")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.overall_rating', 2);
    }
}
