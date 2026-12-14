<?php

namespace Tests\Unit\Services;

use App\Enums\SubmissionStatus;
use App\Models\ClassificationCategory;
use App\Models\ClassificationIndicator;
use App\Models\Evaluation;
use App\Models\Game;
use App\Models\GameVersion;
use App\Models\RatingDecision;
use App\Models\Submission;
use App\Models\User;
use App\Services\EvaluatorReviewService;
use Database\Seeders\MasterClassificationSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use LogicException;
use Tests\TestCase;

class EvaluatorReviewServiceTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, MasterClassificationSeeder::class]);
    }

    public function test_rating_decision_is_strictly_append_only(): void
    {
        $developer = User::factory()->verifiedDeveloper()->create();
        $evaluator = User::factory()->evaluator()->create();
        $game = Game::factory()->create(['developer_profile_id' => $developer->developerProfile->id]);
        $version = GameVersion::factory()->create(['game_id' => $game->id]);
        $submission = Submission::factory()->create([
            'game_version_id' => $version->id,
            'submitted_by' => $developer->id,
            'status' => SubmissionStatus::UnderEvaluation,
        ]);

        $category = ClassificationCategory::query()->where('code', '13+')->firstOrFail();

        $decision = new RatingDecision;
        $decision->forceFill([
            'submission_id' => $submission->id,
            'decided_by' => $evaluator->id,
            'decision' => 'approved',
            'age_category_id' => $category->id,
            'decision_reason' => 'Konten pertarungan fantasi ringan tervalidasi sesuai IGRS 13+.',
            'ai_agreed' => null,
            'decided_at' => now(),
        ])->save();

        try {
            $decision->forceFill(['decision_reason' => 'Edited'])->save();
            $this->fail('Expected LogicException on RatingDecision update.');
        } catch (LogicException) {
            $this->addToAssertionCount(1);
        }

        try {
            $decision->delete();
            $this->fail('Expected LogicException on RatingDecision delete.');
        } catch (LogicException) {
            $this->addToAssertionCount(1);
        }
    }

    public function test_service_escapes_search_wildcards_and_clamps_per_page(): void
    {
        $evaluator = User::factory()->evaluator()->create();
        $developer = User::factory()->verifiedDeveloper()->create();

        $gameA = Game::factory()->create([
            'developer_profile_id' => $developer->developerProfile->id,
            'title' => '100% Real Warrior_Game',
        ]);
        $gameB = Game::factory()->create([
            'developer_profile_id' => $developer->developerProfile->id,
            'title' => 'Real Something Else',
        ]);

        foreach ([$gameA, $gameB] as $game) {
            $version = GameVersion::factory()->create(['game_id' => $game->id]);
            Submission::factory()->create([
                'game_version_id' => $version->id,
                'submitted_by' => $developer->id,
                'status' => SubmissionStatus::WaitingForReview,
                'submitted_at' => now(),
            ]);
        }

        $service = app(EvaluatorReviewService::class);
        $paginator = $service->listQueue($evaluator, [
            'status' => 'waiting_for_review',
            'search' => '100%',
            'per_page' => 999,
        ]);

        $this->assertSame(50, $paginator->perPage());
        $this->assertSame(1, $paginator->total());
        $this->assertSame($gameA->id, $paginator->items()[0]->gameVersion->game_id);
    }

    public function test_decision_approved_swaps_published_version_without_modifying_release_status(): void
    {
        $developer = User::factory()->verifiedDeveloper()->create();
        $evaluator = User::factory()->evaluator()->create();

        $game = Game::factory()->create([
            'developer_profile_id' => $developer->developerProfile->id,
        ]);
        $v1 = GameVersion::factory()->create([
            'game_id' => $game->id,
            'version_number' => '1.0.0',
            'is_published_version' => true,
            'published_at' => now()->subDays(5),
        ]);
        $v2 = GameVersion::factory()->create([
            'game_id' => $game->id,
            'version_number' => '2.0.0',
            'is_published_version' => false,
        ]);
        $submission = Submission::factory()->create([
            'game_version_id' => $v2->id,
            'submitted_by' => $developer->id,
            'status' => SubmissionStatus::UnderEvaluation,
            'submitted_at' => now(),
        ]);

        $evaluation = new Evaluation;
        $evaluation->forceFill([
            'submission_id' => $submission->id,
            'evaluator_id' => $evaluator->id,
            'started_at' => now(),
        ])->save();

        foreach (ClassificationIndicator::query()->where('is_active', true)->get() as $indicator) {
            $evaluation->details()->create([
                'indicator_id' => $indicator->id,
                'is_present' => false,
                'severity' => 'none',
            ]);
        }

        $category15 = ClassificationCategory::query()->where('code', '15+')->firstOrFail();

        $service = app(EvaluatorReviewService::class);
        $result = $service->storeDecision($evaluator, $submission, [
            'decision' => 'approved',
            'age_category_id' => $category15->id,
            'decision_reason' => 'Versi 2.0 telah lulus evaluasi manual menyeluruh oleh Evaluator.',
        ]);

        $v1->refresh();
        $v2->refresh();
        $game->refresh();

        $this->assertFalse($v1->is_published_version);
        $this->assertTrue($v2->is_published_version);
        $this->assertSame($category15->id, $game->official_age_category_id);
        $this->assertSame('unreleased', $game->release_status->value);
        $this->assertNull($result['decision']->ai_agreed);
    }
}
