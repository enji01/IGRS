<?php

namespace Tests\Feature\Api\V1\DeveloperSubmission;

use App\Enums\GameReleaseStatus;
use App\Enums\SubmissionStatus;
use App\Enums\VersionUpdateType;
use App\Models\AiJobLog;
use App\Models\AiResult;
use App\Models\AuditLog;
use App\Models\ClassificationCategory;
use App\Models\Evaluation;
use App\Models\Game;
use App\Models\GameVersion;
use App\Models\Genre;
use App\Models\Platform;
use App\Models\RatingDecision;
use App\Models\Role;
use App\Models\Submission;
use App\Models\User;
use App\Services\AiPreRatingService;
use App\Services\InAppNotificationService;
use Database\Seeders\MasterClassificationSeeder;
use Database\Seeders\MasterTaxonomySeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SubmissionTrackerAndDashboardTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([
            RoleSeeder::class,
            MasterTaxonomySeeder::class,
            MasterClassificationSeeder::class,
        ]);
    }

    public function test_tracker_returns_separated_ai_result_decisions_and_sanitized_audit_timeline(): void
    {
        $owner = User::factory()->verifiedDeveloper()->create();
        $owner->loadMissing('developerProfile');
        $other = User::factory()->verifiedDeveloper()->create();
        $cat13 = ClassificationCategory::query()->where('code', '13+')->firstOrFail();

        $game = Game::factory()->create([
            'developer_profile_id' => $owner->developerProfile->id,
            'official_age_category_id' => $cat13->id,
            'release_status' => GameReleaseStatus::Released,
            'title' => 'Tracker Chronicles',
        ]);
        $version = GameVersion::factory()->create(['game_id' => $game->id, 'version_number' => '1.0.0']);
        $sub = Submission::factory()->create([
            'game_version_id' => $version->id,
            'submitted_by' => $owner->id,
            'status' => SubmissionStatus::AiAnalysis,
        ]);

        // Simulate fallback unavailable storing sensitive internal error message in audit_logs and ai_job_logs
        app(AiPreRatingService::class)->markUnavailable(
            $sub->id,
            'uuid-tracker-test',
            new \RuntimeException('SECRET_INTERNAL_AI_TOKEN_OR_UPSTREAM_500'),
        );

        AiResult::query()->where('submission_id', $sub->id)->update([
            'status' => 'completed',
            'recommended_category_id' => $cat13->id,
            'recommended_age_code' => '13+',
            'overall_confidence' => 0.91,
        ]);

        $jobLog = new AiJobLog;
        $jobLog->forceFill([
            'submission_id' => $sub->id,
            'job_uuid' => 'uuid-tracker-log-2',
            'attempt_number' => 1,
            'status' => 'failed_fallback',
            'error_code' => 'UPSTREAM_SECRET_500',
            'error_message' => 'SECRET_INTERNAL_STACK_TRACE',
            'started_at' => now(),
            'finished_at' => now(),
        ])->save();

        $eval = new Evaluation;
        $eval->forceFill([
            'submission_id' => $sub->id,
            'evaluator_id' => User::factory()->evaluator()->create()->id,
            'started_at' => now(),
        ])->save();

        $decision = new RatingDecision;
        $decision->forceFill([
            'submission_id' => $sub->id,
            'evaluation_id' => $eval->id,
            'decided_by' => $eval->evaluator_id,
            'decision' => 'approved',
            'age_category_id' => $cat13->id,
            'decision_reason' => 'Terverifikasi sesuai IGRS 13+.',
            'ai_agreed' => true,
            'decided_at' => now(),
        ])->save();

        $audit = new AuditLog;
        $audit->forceFill([
            'actor_id' => $owner->id,
            'actor_type' => 'human',
            'actor_email' => 'secret@example.com',
            'actor_role' => 'developer',
            'action' => 'developer.asset_deleted',
            'auditable_type' => $sub->getMorphClass(),
            'auditable_id' => $sub->id,
            'old_values' => ['storage_key' => 'submissions/10/super-secret-path.png'],
            'ip_address' => '192.168.100.55',
            'user_agent' => 'SecretBrowser/1.0',
        ])->save();

        $otherToken = $other->createToken('web')->plainTextToken;
        $this->withToken($otherToken)
            ->getJson("/api/v1/developer/submissions/{$sub->id}/tracker")
            ->assertForbidden()
            ->assertJsonPath('code', 'SUBMISSION_ACCESS_FORBIDDEN');

        app('auth')->forgetGuards();
        $ownerToken = $owner->createToken('web')->plainTextToken;
        $res = $this->withToken($ownerToken)
            ->getJson("/api/v1/developer/submissions/{$sub->id}/tracker")
            ->assertOk()
            ->assertJsonPath('data.submission.id', $sub->id)
            ->assertJsonPath('data.submission.game_version.game.official_age_category.code', '13+')
            ->assertJsonPath('data.ai_result.recommended_age_code', '13+')
            ->assertJsonPath('data.ai_result.requires_human_review', true)
            ->assertJsonPath('data.latest_ai_job.error_code', null)
            ->assertJsonPath('data.latest_ai_job.error_message', null)
            ->assertJsonPath('data.decision_history.0.decision_reason', 'Terverifikasi sesuai IGRS 13+.')
            ->assertJsonPath('data.audit_timeline.0.label', 'Pra-analisis AI tidak tersedia (diteruskan ke antrean manual)')
            ->assertJsonPath('data.audit_timeline.1.label', 'Aset media privat dihapus');

        // Multi-role owner+evaluator on developer route still has AI job error diagnostics redacted
        $evalRoleId = Role::query()->where('slug', 'evaluator')->value('id');
        $owner->roles()->syncWithoutDetaching([$evalRoleId]);
        $this->withToken($ownerToken)
            ->getJson("/api/v1/developer/submissions/{$sub->id}/tracker")
            ->assertOk()
            ->assertJsonPath('data.latest_ai_job.error_code', null)
            ->assertJsonPath('data.latest_ai_job.error_message', null);

        // Verify zero sensitive leaks in serialized tracker JSON
        $rawBody = $res->getContent();
        $this->assertStringNotContainsString('SECRET_INTERNAL_AI_TOKEN_OR_UPSTREAM_500', $rawBody);
        $this->assertStringNotContainsString('SECRET_INTERNAL_STACK_TRACE', $rawBody);
        $this->assertStringNotContainsString('super-secret-path.png', $rawBody);
        $this->assertStringNotContainsString('192.168.100.55', $rawBody);

        // Soft-deleted parent version or game -> 404
        $version->delete();
        $this->withToken($ownerToken)
            ->getJson("/api/v1/developer/submissions/{$sub->id}/tracker")
            ->assertNotFound();

        $version->restore();
        $game->delete();
        $this->withToken($ownerToken)
            ->getJson("/api/v1/developer/submissions/{$sub->id}/tracker")
            ->assertNotFound();
    }

    public function test_developer_dashboard_aggregates_counts_per_latest_game_submission_safely(): void
    {
        $player = User::factory()->player()->create();
        $playerToken = $player->createToken('web')->plainTextToken;

        $this->withToken($playerToken)
            ->getJson('/api/v1/developer/dashboard')
            ->assertOk()
            ->assertJsonPath('data.studio_profile', null)
            ->assertJsonPath('data.counts.total_games', 0);

        $dev = User::factory()->verifiedDeveloper()->create();
        $dev->loadMissing('developerProfile');
        $cat13 = ClassificationCategory::query()->where('code', '13+')->firstOrFail();
        $genreId = Genre::query()->value('id');
        $platformId = Platform::query()->value('id');

        // Game 1: v1 approved (released) + v2 under_evaluation -> counts as in_review=1, released=1, approved=0
        $g1 = Game::factory()->create([
            'developer_profile_id' => $dev->developerProfile->id,
            'official_age_category_id' => $cat13->id,
            'release_status' => GameReleaseStatus::Released,
        ]);
        $g1->genres()->sync([$genreId]);
        $g1->platforms()->sync([$platformId]);
        $v1 = GameVersion::factory()->create(['game_id' => $g1->id, 'version_number' => '1.0.0', 'is_published_version' => true]);
        Submission::factory()->create(['game_version_id' => $v1->id, 'submitted_by' => $dev->id, 'status' => SubmissionStatus::Approved]);
        $v2 = GameVersion::factory()->create(['game_id' => $g1->id, 'version_number' => '2.0.0', 'update_type' => VersionUpdateType::ContentUpdate]);
        Submission::factory()->create(['game_version_id' => $v2->id, 'submitted_by' => $dev->id, 'status' => SubmissionStatus::UnderEvaluation]);

        // Game 2: revision_required attempt 1
        $g2 = Game::factory()->create(['developer_profile_id' => $dev->developerProfile->id]);
        $g2v1 = GameVersion::factory()->create(['game_id' => $g2->id]);
        Submission::factory()->create(['game_version_id' => $g2v1->id, 'submitted_by' => $dev->id, 'status' => SubmissionStatus::RevisionRequired]);

        // Game 3: draft
        $g3 = Game::factory()->create(['developer_profile_id' => $dev->developerProfile->id]);
        $g3v1 = GameVersion::factory()->create(['game_id' => $g3->id]);
        Submission::factory()->create(['game_version_id' => $g3v1->id, 'submitted_by' => $dev->id, 'status' => SubmissionStatus::Draft]);

        app(InAppNotificationService::class)->notifyUser($dev->id, 'decision_approved', 'Test', 'Test body');

        app('auth')->forgetGuards();
        $devToken = $dev->createToken('web')->plainTextToken;
        $this->withToken($devToken)
            ->getJson('/api/v1/developer/dashboard')
            ->assertOk()
            ->assertJsonPath('data.counts.total_games', 3)
            ->assertJsonPath('data.counts.in_review_count', 1)
            ->assertJsonPath('data.counts.revision_required_count', 1)
            ->assertJsonPath('data.counts.draft_count', 1)
            ->assertJsonPath('data.counts.approved_count', 0)
            ->assertJsonPath('data.counts.rejected_count', 0)
            ->assertJsonPath('data.counts.released_count', 1)
            ->assertJsonPath('data.unread_notifications_count', 1)
            ->assertJsonCount(3, 'data.recent_submissions');
    }
}
