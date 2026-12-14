<?php

namespace Tests\Feature\Api\V1\Evaluator;

use App\Enums\SubmissionStatus;
use App\Models\AiResult;
use App\Models\ClassificationCategory;
use App\Models\ClassificationIndicator;
use App\Models\DeveloperProfile;
use App\Models\Evaluation;
use App\Models\Game;
use App\Models\GameVersion;
use App\Models\Role;
use App\Models\Submission;
use App\Models\User;
use Database\Seeders\MasterClassificationSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class EvaluatorReviewWorkflowTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, MasterClassificationSeeder::class]);
    }

    public function test_rbac_draft_self_evaluation_and_trashed_profile_coi_are_blocked(): void
    {
        $player = User::factory()->player()->create();
        $admin = User::factory()->admin()->create();
        $evaluatorRoleId = Role::query()->where('slug', 'evaluator')->value('id');

        // Multi-role user with both developer (later soft-deleted) and evaluator roles
        $multiUser = User::factory()->verifiedDeveloper()->create();
        $multiUser->roles()->syncWithoutDetaching([$evaluatorRoleId]);
        $multiUser->loadMissing('developerProfile');

        $ownGame = Game::factory()->create([
            'developer_profile_id' => $multiUser->developerProfile->id,
            'title' => 'Own Studio Secret Game',
        ]);
        $ownVersion = GameVersion::factory()->create(['game_id' => $ownGame->id]);
        $ownSubmission = Submission::factory()->create([
            'game_version_id' => $ownVersion->id,
            'submitted_by' => $multiUser->id,
            'status' => SubmissionStatus::WaitingForReview,
            'submitted_at' => now(),
        ]);

        // Soft-delete developer profile to verify COI bypass protection (C-1)
        $multiUser->developerProfile->delete();

        $otherDev = User::factory()->verifiedDeveloper()->create();
        $otherGame = Game::factory()->create([
            'developer_profile_id' => $otherDev->developerProfile->id,
            'title' => 'Draft Should Not Leak',
        ]);
        $draftSubmission = Submission::factory()->create([
            'game_version_id' => GameVersion::factory()->create(['game_id' => $otherGame->id])->id,
            'submitted_by' => $otherDev->id,
            'status' => SubmissionStatus::Draft,
        ]);

        // Non-evaluators rejected 403
        $this->withToken($player->createToken('web')->plainTextToken)
            ->getJson('/api/v1/evaluator/queue')
            ->assertForbidden();

        app('auth')->forgetGuards();
        $this->withToken($admin->createToken('web')->plainTextToken)
            ->getJson('/api/v1/evaluator/queue')
            ->assertForbidden();

        // Queue hides Draft AND self-owned games even when DeveloperProfile is soft-deleted
        app('auth')->forgetGuards();
        $multiToken = $multiUser->createToken('web')->plainTextToken;
        $this->withToken($multiToken)
            ->getJson('/api/v1/evaluator/queue')
            ->assertOk()
            ->assertJsonCount(0, 'data');

        // Direct workbench & start blocked with 403 SELF_EVALUATION_FORBIDDEN
        $this->withToken($multiToken)
            ->getJson("/api/v1/evaluator/reviews/{$ownSubmission->id}")
            ->assertForbidden()
            ->assertJsonPath('code', 'SELF_EVALUATION_FORBIDDEN');

        $this->withToken($multiToken)
            ->postJson("/api/v1/evaluator/reviews/{$ownSubmission->id}/start")
            ->assertForbidden()
            ->assertJsonPath('code', 'SELF_EVALUATION_FORBIDDEN');

        // Draft blocked with 403 DRAFT_NOT_EVALUABLE
        $this->withToken($multiToken)
            ->getJson("/api/v1/evaluator/reviews/{$draftSubmission->id}")
            ->assertForbidden()
            ->assertJsonPath('code', 'DRAFT_NOT_EVALUABLE');
    }

    public function test_evaluator_claim_lock_assessment_and_official_decision_flow(): void
    {
        $developer = User::factory()->verifiedDeveloper()->create();
        $evaluatorOne = User::factory()->evaluator()->create();
        $evaluatorTwo = User::factory()->evaluator()->create();

        $game = Game::factory()->create([
            'developer_profile_id' => $developer->developerProfile->id,
            'title' => 'Garuda Taktis',
        ]);
        $version = GameVersion::factory()->create(['game_id' => $game->id, 'version_number' => '1.0.0']);
        $submission = Submission::factory()->create([
            'game_version_id' => $version->id,
            'submitted_by' => $developer->id,
            'status' => SubmissionStatus::AiUnavailable,
            'submitted_at' => now(),
        ]);

        $cat13 = ClassificationCategory::query()->where('code', '13+')->firstOrFail();
        AiResult::factory()->create([
            'submission_id' => $submission->id,
            'recommended_category_id' => $cat13->id,
            'recommended_age_code' => '13+',
            'status' => 'completed',
        ]);

        $tokenOne = $evaluatorOne->createToken('web')->plainTextToken;
        $tokenTwo = $evaluatorTwo->createToken('web')->plainTextToken;
        $indicators = ClassificationIndicator::query()->where('is_active', true)->orderBy('sort_order')->get();
        $firstIndicator = $indicators->firstOrFail();

        // 0. Before claiming (ai_unavailable), PUT /assessment and POST /decision return 409
        $this->withToken($tokenOne)
            ->putJson("/api/v1/evaluator/reviews/{$submission->id}/assessment", [
                'details' => [
                    [
                        'indicator_id' => $firstIndicator->id,
                        'is_present' => false,
                        'severity' => 'none',
                    ],
                ],
            ])
            ->assertStatus(409)
            ->assertJsonPath('code', 'SUBMISSION_NOT_UNDER_EVALUATION');

        $this->withToken($tokenOne)
            ->postJson("/api/v1/evaluator/reviews/{$submission->id}/decision", [
                'decision' => 'rejected',
                'decision_reason' => 'Belum memulai klaim review sebelum menolak pengajuan.',
            ])
            ->assertStatus(409)
            ->assertJsonPath('code', 'INVALID_STATUS_TRANSITION');

        // 1. Evaluator 1 claims ai_unavailable -> under_evaluation; idempotent retry stays 200
        $this->withToken($tokenOne)
            ->postJson("/api/v1/evaluator/reviews/{$submission->id}/start")
            ->assertOk()
            ->assertJsonPath('data.status', 'under_evaluation')
            ->assertJsonPath('data.evaluation.evaluator_id', $evaluatorOne->id);

        $this->withToken($tokenOne)
            ->postJson("/api/v1/evaluator/reviews/{$submission->id}/start")
            ->assertOk()
            ->assertJsonPath('data.status', 'under_evaluation');

        // 2. Evaluator 2 blocked from claiming, editing assessment, or deciding -> 409 EVALUATION_CLAIMED_BY_OTHER
        app('auth')->forgetGuards();
        $this->withToken($tokenTwo)
            ->postJson("/api/v1/evaluator/reviews/{$submission->id}/start")
            ->assertStatus(409)
            ->assertJsonPath('code', 'EVALUATION_CLAIMED_BY_OTHER');

        $this->withToken($tokenTwo)
            ->putJson("/api/v1/evaluator/reviews/{$submission->id}/assessment", [
                'details' => [
                    [
                        'indicator_id' => $firstIndicator->id,
                        'is_present' => false,
                        'severity' => 'none',
                    ],
                ],
            ])
            ->assertStatus(409)
            ->assertJsonPath('code', 'EVALUATION_CLAIMED_BY_OTHER');

        $this->withToken($tokenTwo)
            ->postJson("/api/v1/evaluator/reviews/{$submission->id}/decision", [
                'decision' => 'rejected',
                'decision_reason' => 'Evaluator lain mencoba memotong antrean penilaian.',
            ])
            ->assertStatus(409)
            ->assertJsonPath('code', 'EVALUATION_CLAIMED_BY_OTHER');

        // 3. Partial assessment allows saving draft notes; decision=approved rejects incomplete assessment (422)
        app('auth')->forgetGuards();

        $this->withToken($tokenOne)
            ->putJson("/api/v1/evaluator/reviews/{$submission->id}/assessment", [
                'recommended_category_id' => $cat13->id,
                'assessment_summary' => 'Penilaian sementara sebelum cek video lengkap.',
                'details' => [
                    [
                        'indicator_id' => $firstIndicator->id,
                        'is_present' => true,
                        'severity' => 'moderate',
                        'evaluator_notes' => 'Pertarungan senjata tajam ringan.',
                    ],
                ],
            ])
            ->assertOk()
            ->assertJsonCount(1, 'data.details');

        $this->withToken($tokenOne)
            ->postJson("/api/v1/evaluator/reviews/{$submission->id}/decision", [
                'decision' => 'approved',
                'age_category_id' => $cat13->id,
                'decision_reason' => 'Memutuskan approval dengan assessment belum lengkap.',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['evaluation']);

        // 4. revision_required rejects non-null age_category_id (422)
        $this->withToken($tokenOne)
            ->postJson("/api/v1/evaluator/reviews/{$submission->id}/decision", [
                'decision' => 'revision_required',
                'age_category_id' => $cat13->id,
                'decision_reason' => 'Kategori usia tidak boleh dikirim saat meminta revisi.',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['age_category_id']);

        // 5. Full assessment sync & final approved decision -> updates official_age_category_id & ai_agreed
        $fullDetails = $indicators->map(fn (ClassificationIndicator $indicator): array => [
            'indicator_id' => $indicator->id,
            'is_present' => $indicator->id === $firstIndicator->id,
            'severity' => $indicator->id === $firstIndicator->id ? 'moderate' : 'none',
            'evaluator_notes' => $indicator->id === $firstIndicator->id ? 'Tervalidasi via video gameplay.' : null,
        ])->values()->all();

        $this->withToken($tokenOne)
            ->putJson("/api/v1/evaluator/reviews/{$submission->id}/assessment", [
                'recommended_category_id' => $cat13->id,
                'assessment_summary' => 'Video gameplay, screenshot, dan deklarasi telah ditinjau menyeluruh.',
                'details' => $fullDetails,
            ])
            ->assertOk()
            ->assertJsonCount($indicators->count(), 'data.details');

        $this->withToken($tokenOne)
            ->postJson("/api/v1/evaluator/reviews/{$submission->id}/decision", [
                'decision' => 'approved',
                'age_category_id' => $cat13->id,
                'decision_reason' => 'Seluruh bukti konsisten untuk klasifikasi resmi IGRS 13+.',
            ])
            ->assertOk()
            ->assertJsonPath('data.submission.status', 'approved')
            ->assertJsonPath('data.decision.decision', 'approved')
            ->assertJsonPath('data.decision.ai_agreed', true)
            ->assertJsonPath('data.submission.game_version.game.official_age_category.code', '13+');

        // 6. Workbench GET includes full game-wide decision_history & master categories/indicators without lazy load issues
        $this->withToken($tokenOne)
            ->getJson("/api/v1/evaluator/reviews/{$submission->id}")
            ->assertOk()
            ->assertJsonCount(1, 'data.decision_history')
            ->assertJsonCount(6, 'data.categories')
            ->assertJsonCount($indicators->count(), 'data.indicators');

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $evaluatorOne->id,
            'action' => 'evaluator.decision_submitted',
            'auditable_id' => $submission->id,
        ]);
    }

    public function test_soft_deleted_parent_game_returns_404_and_is_excluded_from_queue(): void
    {
        $evaluator = User::factory()->evaluator()->create();
        $developer = User::factory()->verifiedDeveloper()->create();
        $game = Game::factory()->create(['developer_profile_id' => $developer->developerProfile->id]);
        $version = GameVersion::factory()->create(['game_id' => $game->id]);
        $submission = Submission::factory()->create([
            'game_version_id' => $version->id,
            'submitted_by' => $developer->id,
            'status' => SubmissionStatus::WaitingForReview,
            'submitted_at' => now(),
        ]);

        $game->delete();

        $token = $evaluator->createToken('web')->plainTextToken;
        $this->withToken($token)
            ->getJson('/api/v1/evaluator/queue')
            ->assertOk()
            ->assertJsonCount(0, 'data');

        $this->withToken($token)
            ->getJson("/api/v1/evaluator/reviews/{$submission->id}")
            ->assertNotFound()
            ->assertJsonPath('code', 'SUBMISSION_PARENT_NOT_FOUND');
    }

    public function test_revision_required_rejected_and_delete_draft_evaluation_guard(): void
    {
        $developer = User::factory()->verifiedDeveloper()->create();
        $evaluator = User::factory()->evaluator()->create();
        $evalToken = $evaluator->createToken('web')->plainTextToken;
        $devToken = $developer->createToken('web')->plainTextToken;

        // A. revision_required decision succeeds without requiring complete assessment
        $gameRev = Game::factory()->create(['developer_profile_id' => $developer->developerProfile->id]);
        $versionRev = GameVersion::factory()->create(['game_id' => $gameRev->id]);
        $subRev = Submission::factory()->create([
            'game_version_id' => $versionRev->id,
            'submitted_by' => $developer->id,
            'status' => SubmissionStatus::WaitingForReview,
            'submitted_at' => now(),
        ]);

        $this->withToken($evalToken)->postJson("/api/v1/evaluator/reviews/{$subRev->id}/start")->assertOk();
        $this->withToken($evalToken)
            ->postJson("/api/v1/evaluator/reviews/{$subRev->id}/decision", [
                'decision' => 'revision_required',
                'decision_reason' => 'Video gameplay terlalu gelap; harap unggah tangkapan ulang yang jelas.',
            ])
            ->assertOk()
            ->assertJsonPath('data.submission.status', 'revision_required')
            ->assertJsonPath('data.decision.decision', 'revision_required')
            ->assertJsonPath('data.decision.age_category', null)
            ->assertJsonPath('data.decision.ai_agreed', null);

        $gameRev->refresh();
        $versionRev->refresh();
        $this->assertNull($gameRev->official_age_category_id);
        $this->assertFalse($versionRev->is_published_version);
        $this->assertNotNull(Evaluation::query()->where('submission_id', $subRev->id)->value('completed_at'));

        // B. rejected decision succeeds and keeps official category null
        $gameRej = Game::factory()->create(['developer_profile_id' => $developer->developerProfile->id]);
        $versionRej = GameVersion::factory()->create(['game_id' => $gameRej->id]);
        $subRej = Submission::factory()->create([
            'game_version_id' => $versionRej->id,
            'submitted_by' => $developer->id,
            'status' => SubmissionStatus::WaitingForReview,
            'submitted_at' => now(),
        ]);

        $this->withToken($evalToken)->postJson("/api/v1/evaluator/reviews/{$subRej->id}/start")->assertOk();
        $this->withToken($evalToken)
            ->postJson("/api/v1/evaluator/reviews/{$subRej->id}/decision", [
                'decision' => 'rejected',
                'decision_reason' => 'Konten melanggar ketentuan simulasi IGRS dan tidak layak diklasifikasi.',
            ])
            ->assertOk()
            ->assertJsonPath('data.submission.status', 'rejected')
            ->assertJsonPath('data.decision.decision', 'rejected')
            ->assertJsonPath('data.decision.age_category', null);

        $this->assertDatabaseHas('rating_decisions', [
            'submission_id' => $subRej->id,
            'decision' => 'rejected',
        ]);

        // C. deleteDraft() rejects 409 DRAFT_DELETE_FORBIDDEN when evaluation/rating_decision record exists
        $draftSub = Submission::factory()->create([
            'game_version_id' => GameVersion::factory()->create(['game_id' => $gameRev->id])->id,
            'submitted_by' => $developer->id,
            'status' => SubmissionStatus::Draft,
        ]);
        $strayEval = new Evaluation;
        $strayEval->forceFill([
            'submission_id' => $draftSub->id,
            'evaluator_id' => $evaluator->id,
            'started_at' => now(),
        ])->save();

        app('auth')->forgetGuards();
        $this->withToken($devToken)
            ->deleteJson("/api/v1/developer/submissions/{$draftSub->id}")
            ->assertStatus(409)
            ->assertJsonPath('code', 'DRAFT_DELETE_FORBIDDEN');
    }
}
