<?php

namespace Tests\Feature\Api\V1\AiPipeline;

use App\Enums\AssetType;
use App\Enums\AuditActorType;
use App\Enums\SubmissionStatus;
use App\Exceptions\NonRetryableAiException;
use App\Jobs\AnalyzeSubmissionJob;
use App\Models\AiJobLog;
use App\Models\AiResult;
use App\Models\ClassificationIndicator;
use App\Models\Game;
use App\Models\GameAsset;
use App\Models\GameVersion;
use App\Models\Genre;
use App\Models\Platform;
use App\Models\Submission;
use App\Models\User;
use App\Services\AiPreRatingService;
use Database\Seeders\MasterClassificationSeeder;
use Database\Seeders\MasterTaxonomySeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Tests\TestCase;

class AiPreRatingPipelineTest extends TestCase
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

    public function test_submit_dispatches_analyze_submission_job_after_commit(): void
    {
        Queue::fake();

        $developer = User::factory()->verifiedDeveloper()->create();
        $submission = $this->createCompleteDraftSubmission($developer);
        $token = $developer->createToken('web')->plainTextToken;

        $this->withToken($token)
            ->postJson("/api/v1/developer/submissions/{$submission->id}/submit")
            ->assertOk()
            ->assertJsonPath('data.status', 'submitted');

        Queue::assertPushed(AnalyzeSubmissionJob::class, function (AnalyzeSubmissionJob $job) use ($submission): bool {
            return $job->submissionId === $submission->id && $job->afterCommit === true;
        });
    }

    public function test_job_executes_successfully_stores_ai_result_job_log_and_system_audit(): void
    {
        Storage::fake('private');
        config()->set('services.ai.base_url', 'http://127.0.0.1:8001');
        config()->set('services.ai.token', 'secret-worker-token');

        $developer = User::factory()->verifiedDeveloper()->create();
        $submission = $this->createSubmittedSubmissionWithPrivateAssets($developer);
        $screenshot = $submission->assets()->where('asset_type', AssetType::Screenshot)->firstOrFail();

        Http::fake([
            'http://127.0.0.1:8001/api/v1/analyze' => Http::response([
                'submission_id' => $submission->id,
                'recommended_age_category' => '13+',
                'overall_confidence' => 0.865,
                'ai_model_version' => 'igrs-heuristic-v1',
                'ai_provider' => 'heuristic',
                'uncertainty_notes' => 'Video trailer tidak dianalisis pada MVP.',
                'requires_human_review' => true,
                'findings' => [
                    [
                        'indicator_code' => 'violence',
                        'detected' => true,
                        'severity' => 'moderate',
                        'confidence_score' => 0.85,
                        'evidence_asset_ids' => [$screenshot->id, 999999],
                        'notes' => 'Adegan pertempuran terdeteksi.',
                    ],
                ],
            ], 200),
        ]);

        $job = new AnalyzeSubmissionJob($submission->id);
        $job->handle(app(AiPreRatingService::class));

        Http::assertSent(function ($request) use ($screenshot): bool {
            $body = $request->data();

            return $request->hasHeader('X-Internal-Service-Token', 'secret-worker-token')
                && ($body['screenshots'][0]['asset_id'] ?? null) === $screenshot->id
                && ! empty($body['screenshots'][0]['image_base64'])
                && ! array_key_exists('file_url', $body['screenshots'][0] ?? []);
        });

        $submission->refresh();
        $this->assertSame(SubmissionStatus::WaitingForReview, $submission->status);

        $aiResult = AiResult::query()->where('submission_id', $submission->id)->firstOrFail();
        $this->assertSame('completed', $aiResult->status);
        $this->assertSame('13+', $aiResult->recommended_age_code);
        $this->assertTrue($aiResult->requires_human_review);
        $this->assertSame([$screenshot->id], $aiResult->findings[0]['evidence_asset_ids']);

        $this->assertDatabaseHas('ai_job_logs', [
            'submission_id' => $submission->id,
            'status' => 'succeeded',
            'http_status' => 200,
        ]);

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => null,
            'actor_type' => AuditActorType::System->value,
            'action' => 'system.ai_analysis_started',
            'auditable_id' => $submission->id,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => null,
            'actor_type' => AuditActorType::System->value,
            'action' => 'system.ai_analysis_completed',
            'auditable_id' => $submission->id,
        ]);
    }

    public function test_job_fallback_marks_ai_unavailable_and_resets_stale_result_columns(): void
    {
        $developer = User::factory()->verifiedDeveloper()->create();
        $submission = $this->createSubmittedSubmissionWithPrivateAssets($developer);

        // Pre-seed stale completed result (e.g. from prior cycle) to verify W1 reset on fallback
        AiResult::factory()->create([
            'submission_id' => $submission->id,
            'recommended_age_code' => '18+',
            'status' => 'completed',
            'overall_confidence' => 0.91,
            'ai_provider' => 'heuristic',
            'ai_model_version' => 'old-v1',
            'findings' => [['indicator_code' => 'violence']],
            'analyzed_at' => now(),
        ]);

        $openLog = AiJobLog::factory()->create([
            'submission_id' => $submission->id,
            'job_uuid' => 'test-uuid-fallback',
            'attempt_number' => 3,
            'status' => 'retrying',
            'provider' => 'gemini',
            'started_at' => now(),
            'finished_at' => null,
        ]);

        $job = new AnalyzeSubmissionJob($submission->id);
        $job->failed(new RuntimeException('Upstream AI timeout after 30s'));

        $submission->refresh();
        $this->assertSame(SubmissionStatus::AiUnavailable, $submission->status);

        $aiResult = AiResult::query()->where('submission_id', $submission->id)->firstOrFail();
        $this->assertSame('unavailable', $aiResult->status);
        $this->assertNull($aiResult->recommended_category_id);
        $this->assertNull($aiResult->recommended_age_code);
        $this->assertNull($aiResult->overall_confidence);
        $this->assertNull($aiResult->findings);
        $this->assertNull($aiResult->analyzed_at);

        $openLog->refresh();
        $this->assertSame('failed_fallback', $openLog->status);

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => null,
            'actor_type' => AuditActorType::System->value,
            'action' => 'system.ai_fallback_unavailable',
            'auditable_id' => $submission->id,
        ]);
    }

    public function test_non_retryable_401_from_ai_service_fails_fast_and_job_marks_unavailable(): void
    {
        Storage::fake('private');
        config()->set('services.ai.base_url', 'http://127.0.0.1:8001');
        config()->set('services.ai.token', 'wrong-token');

        $developer = User::factory()->verifiedDeveloper()->create();
        $submission = $this->createSubmittedSubmissionWithPrivateAssets($developer);

        Http::fake([
            'http://127.0.0.1:8001/api/v1/analyze' => Http::response(['detail' => 'Invalid token'], 401),
        ]);

        $job = new AnalyzeSubmissionJob($submission->id);
        $job->handle(app(AiPreRatingService::class));

        $submission->refresh();
        $this->assertSame(SubmissionStatus::AiUnavailable, $submission->status);
        $this->assertDatabaseHas('ai_job_logs', [
            'submission_id' => $submission->id,
            'status' => 'failed_fallback',
            'http_status' => 401,
        ]);
    }

    public function test_transient_503_records_retrying_log_and_rethrows(): void
    {
        Storage::fake('private');
        config()->set('services.ai.base_url', 'http://127.0.0.1:8001');
        config()->set('services.ai.token', 'secret-token');

        $developer = User::factory()->verifiedDeveloper()->create();
        $submission = $this->createSubmittedSubmissionWithPrivateAssets($developer);

        Http::fake([
            'http://127.0.0.1:8001/api/v1/analyze' => Http::response(['detail' => 'Upstream down'], 503),
        ]);

        $threw = false;
        try {
            (new AnalyzeSubmissionJob($submission->id))->handle(app(AiPreRatingService::class));
        } catch (RuntimeException) {
            $threw = true;
        }

        $this->assertTrue($threw);
        $this->assertDatabaseHas('ai_job_logs', [
            'submission_id' => $submission->id,
            'status' => 'retrying',
            'http_status' => 503,
        ]);
    }

    public function test_non_retryable_exception_type_is_thrown_by_service(): void
    {
        Storage::fake('private');
        config()->set('services.ai.base_url', 'http://127.0.0.1:8001');
        config()->set('services.ai.token', 'wrong-token');

        $developer = User::factory()->verifiedDeveloper()->create();
        $submission = $this->createSubmittedSubmissionWithPrivateAssets($developer);

        Http::fake([
            'http://127.0.0.1:8001/api/v1/analyze' => Http::response(['detail' => 'Invalid token'], 401),
        ]);

        $this->expectException(NonRetryableAiException::class);
        app(AiPreRatingService::class)->processSubmission($submission->id, 'uuid-non-retryable', 1);
    }

    public function test_ai_result_endpoint_enforces_rbac_and_manual_retry_respects_cooldown_and_limit(): void
    {
        Queue::fake();

        $owner = User::factory()->verifiedDeveloper()->create();
        $otherDev = User::factory()->verifiedDeveloper()->create();
        $evaluator = User::factory()->evaluator()->create();
        $admin = User::factory()->admin()->create();

        $draftSubmission = $this->createCompleteDraftSubmission($owner);
        $unavailableSubmission = $this->createSubmittedSubmissionWithPrivateAssets($owner);
        $unavailableSubmission->forceFill(['status' => SubmissionStatus::AiUnavailable])->save();

        // Evaluator blocked on Draft (403); Owner allowed (200 with ai_result: null)
        $this->withToken($evaluator->createToken('web')->plainTextToken)
            ->getJson("/api/v1/submissions/{$draftSubmission->id}/ai-result")
            ->assertForbidden();

        app('auth')->forgetGuards();
        $this->withToken($owner->createToken('web')->plainTextToken)
            ->getJson("/api/v1/submissions/{$draftSubmission->id}/ai-result")
            ->assertOk()
            ->assertJsonPath('data.submission_id', $draftSubmission->id)
            ->assertJsonPath('data.ai_result', null);

        // Other studio forbidden
        app('auth')->forgetGuards();
        $this->withToken($otherDev->createToken('web')->plainTextToken)
            ->getJson("/api/v1/submissions/{$unavailableSubmission->id}/ai-result")
            ->assertForbidden();

        // Owner allowed to read unavailable submission status, Evaluator & Admin allowed
        app('auth')->forgetGuards();
        $this->withToken($evaluator->createToken('web')->plainTextToken)
            ->getJson("/api/v1/submissions/{$unavailableSubmission->id}/ai-result")
            ->assertOk();

        // Developer forbidden from triggering manual retry
        app('auth')->forgetGuards();
        $this->withToken($owner->createToken('web')->plainTextToken)
            ->postJson("/api/v1/submissions/{$unavailableSubmission->id}/ai-retry")
            ->assertForbidden();

        // Evaluator can trigger retry from ai_unavailable -> ai_analysis
        app('auth')->forgetGuards();
        $this->withToken($evaluator->createToken('web')->plainTextToken)
            ->postJson("/api/v1/submissions/{$unavailableSubmission->id}/ai-retry")
            ->assertOk()
            ->assertJsonPath('data.status', 'ai_analysis');

        Queue::assertPushed(AnalyzeSubmissionJob::class);

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $evaluator->id,
            'action' => 'submission.ai_retry_triggered',
            'auditable_id' => $unavailableSubmission->id,
        ]);

        // Cooldown guard (429) if another ai_unavailable occurs within 60s
        $unavailableSubmission->refresh()->forceFill(['status' => SubmissionStatus::AiUnavailable])->save();
        AiJobLog::factory()->create([
            'submission_id' => $unavailableSubmission->id,
            'job_uuid' => 'recent-retry-uuid',
            'attempt_number' => 1,
            'status' => 'failed_fallback',
            'started_at' => now(),
            'finished_at' => now(),
        ]);

        app('auth')->forgetGuards();
        $this->withToken($admin->createToken('web')->plainTextToken)
            ->postJson("/api/v1/submissions/{$unavailableSubmission->id}/ai-retry")
            ->assertStatus(429)
            ->assertJsonPath('code', 'AI_RETRY_COOLDOWN');

        // Exceeding max_manual_retries (409 AI_RETRY_LIMIT_REACHED) even after cooldown expires
        config()->set('services.ai.max_manual_retries', 1);
        app('auth')->forgetGuards();
        $this->withToken($admin->createToken('web')->plainTextToken)
            ->postJson("/api/v1/submissions/{$unavailableSubmission->id}/ai-retry")
            ->assertStatus(409)
            ->assertJsonPath('code', 'AI_RETRY_LIMIT_REACHED');
    }

    private function createCompleteDraftSubmission(User $developer): Submission
    {
        $developer->loadMissing('developerProfile');
        $game = Game::factory()->create([
            'developer_profile_id' => $developer->developerProfile->id,
        ]);
        $game->genres()->sync(Genre::query()->take(1)->pluck('id')->all());
        $game->platforms()->sync(Platform::query()->take(1)->pluck('id')->all());

        $version = GameVersion::factory()->create([
            'game_id' => $game->id,
            'version_number' => '1.0.0',
        ]);

        $submission = Submission::factory()->create([
            'game_version_id' => $version->id,
            'submitted_by' => $developer->id,
            'status' => SubmissionStatus::Draft,
        ]);

        Storage::fake('private');
        Storage::disk('private')->put("submissions/{$submission->id}/cover.png", 'fake-png');
        Storage::disk('private')->put("submissions/{$submission->id}/screen.png", 'fake-png');

        GameAsset::factory()->create([
            'submission_id' => $submission->id,
            'uploaded_by' => $developer->id,
            'asset_type' => AssetType::Cover,
            'storage_key' => "submissions/{$submission->id}/cover.png",
        ]);
        GameAsset::factory()->create([
            'submission_id' => $submission->id,
            'uploaded_by' => $developer->id,
            'asset_type' => AssetType::Screenshot,
            'storage_key' => "submissions/{$submission->id}/screen.png",
        ]);

        $declaration = $submission->contentDeclaration()->create([
            'declared_by' => $developer->id,
            'confirmed_accurate' => true,
            'declared_at' => now(),
        ]);
        foreach (ClassificationIndicator::query()->where('is_active', true)->get() as $indicator) {
            $declaration->details()->create([
                'indicator_id' => $indicator->id,
                'is_present' => false,
                'severity' => 'none',
            ]);
        }

        return $submission;
    }

    private function createSubmittedSubmissionWithPrivateAssets(User $developer): Submission
    {
        $submission = $this->createCompleteDraftSubmission($developer);
        $submission->forceFill([
            'status' => SubmissionStatus::Submitted,
            'submitted_at' => now(),
        ])->save();

        GameAsset::factory()->create([
            'submission_id' => $submission->id,
            'uploaded_by' => $developer->id,
            'asset_type' => AssetType::GameplayVideo,
            'mime_type' => 'video/mp4',
            'original_filename' => 'gameplay.mp4',
            'storage_key' => "submissions/{$submission->id}/gameplay.mp4",
        ]);

        return $submission;
    }
}
