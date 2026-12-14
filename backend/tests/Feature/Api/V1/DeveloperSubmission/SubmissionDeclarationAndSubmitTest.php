<?php

namespace Tests\Feature\Api\V1\DeveloperSubmission;

use App\Enums\AssetType;
use App\Enums\DeveloperVerificationStatus;
use App\Enums\SubmissionStatus;
use App\Models\ClassificationIndicator;
use App\Models\ContentDeclaration;
use App\Models\DeveloperProfile;
use App\Models\Game;
use App\Models\GameAsset;
use App\Models\GameVersion;
use App\Models\Genre;
use App\Models\Platform;
use App\Models\Submission;
use App\Models\User;
use Database\Seeders\MasterClassificationSeeder;
use Database\Seeders\MasterTaxonomySeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SubmissionDeclarationAndSubmitTest extends TestCase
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

    public function test_declaration_validates_cross_fields_and_performs_full_sync(): void
    {
        $developer = User::factory()->verifiedDeveloper()->create();
        $developer->loadMissing('developerProfile');
        $submission = $this->createDraftWithTaxonomies($developer);
        $token = $developer->createToken('web')->plainTextToken;

        $indicators = ClassificationIndicator::query()
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->get();

        $firstIndicator = $indicators->firstOrFail();

        // 1. Cross-validation rejects is_present=true with severity=none
        $this->withToken($token)
            ->putJson("/api/v1/developer/submissions/{$submission->id}/declaration", [
                'confirmed_accurate' => false,
                'details' => [
                    [
                        'indicator_id' => $firstIndicator->id,
                        'is_present' => true,
                        'severity' => 'none',
                    ],
                ],
            ])
            ->assertUnprocessable();

        // 2. Rejects confirmed_accurate=true when active indicators are missing
        $this->withToken($token)
            ->putJson("/api/v1/developer/submissions/{$submission->id}/declaration", [
                'confirmed_accurate' => true,
                'details' => [
                    [
                        'indicator_id' => $firstIndicator->id,
                        'is_present' => true,
                        'severity' => 'mild',
                        'developer_notes' => 'Pertarungan pedang fantasi ringan.',
                    ],
                ],
            ])
            ->assertUnprocessable();

        // 3. Partial draft save creates 2 detail rows, then subsequent PUT full-sync removes omitted rows
        $secondIndicator = $indicators->get(1);
        $this->withToken($token)
            ->putJson("/api/v1/developer/submissions/{$submission->id}/declaration", [
                'confirmed_accurate' => false,
                'details' => [
                    ['indicator_id' => $firstIndicator->id, 'is_present' => true, 'severity' => 'mild'],
                    ['indicator_id' => $secondIndicator->id, 'is_present' => false, 'severity' => 'strong'],
                ],
            ])
            ->assertOk()
            ->assertJsonPath('data.details.1.severity', 'none');

        $declaration = ContentDeclaration::query()->where('submission_id', $submission->id)->firstOrFail();
        $this->assertDatabaseCount('declaration_details', 2);

        $fullDetails = $indicators->map(fn (ClassificationIndicator $indicator) => [
            'indicator_id' => $indicator->id,
            'is_present' => $indicator->id === $firstIndicator->id,
            'severity' => $indicator->id === $firstIndicator->id ? 'moderate' : 'none',
        ])->values()->all();

        // Save omitting secondIndicator manually? No, check full sync by saving only firstIndicator with confirmed_accurate=false
        $this->withToken($token)
            ->putJson("/api/v1/developer/submissions/{$submission->id}/declaration", [
                'confirmed_accurate' => false,
                'additional_notes' => 'Full sync replacement check',
                'details' => [
                    ['indicator_id' => $firstIndicator->id, 'is_present' => true, 'severity' => 'moderate'],
                ],
            ])
            ->assertOk()
            ->assertJsonCount(1, 'data.details');

        $this->assertDatabaseMissing('declaration_details', [
            'content_declaration_id' => $declaration->id,
            'indicator_id' => $secondIndicator->id,
        ]);

        // Finally save complete confirmed declaration
        $this->withToken($token)
            ->putJson("/api/v1/developer/submissions/{$submission->id}/declaration", [
                'confirmed_accurate' => true,
                'additional_notes' => 'Seluruh indikator telah diperiksa secara akurat.',
                'details' => $fullDetails,
            ])
            ->assertOk()
            ->assertJsonPath('data.confirmed_accurate', true)
            ->assertJsonCount($indicators->count(), 'data.details');

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $developer->id,
            'action' => 'developer.declaration_saved',
            'auditable_id' => $declaration->id,
        ]);
    }

    public function test_submit_blocks_unverified_developer_and_incomplete_draft_then_submits_cleanly(): void
    {
        // Pending developer cannot submit (RULE-07) -> 403 DEVELOPER_NOT_VERIFIED
        $pendingUser = User::factory()->player()->create();
        DeveloperProfile::factory()->create([
            'user_id' => $pendingUser->id,
            'verification_status' => DeveloperVerificationStatus::Pending,
        ]);
        $pendingUser->loadMissing('developerProfile');
        $pendingSubmission = $this->createDraftWithTaxonomies($pendingUser);
        $pendingToken = $pendingUser->createToken('web')->plainTextToken;

        $this->withToken($pendingToken)
            ->postJson("/api/v1/developer/submissions/{$pendingSubmission->id}/submit")
            ->assertForbidden()
            ->assertJsonPath('code', 'DEVELOPER_NOT_VERIFIED');

        // Verified developer with incomplete assets/declaration -> 422
        app('auth')->forgetGuards();
        $verified = User::factory()->verifiedDeveloper()->create();
        $verified->loadMissing('developerProfile');
        $submission = $this->createDraftWithTaxonomies($verified);
        $verifiedToken = $verified->createToken('web')->plainTextToken;

        $this->withToken($verifiedToken)
            ->postJson("/api/v1/developer/submissions/{$submission->id}/submit")
            ->assertUnprocessable();

        // Add Cover + Screenshot + Confirmed Full Declaration
        GameAsset::factory()->create([
            'submission_id' => $submission->id,
            'uploaded_by' => $verified->id,
            'asset_type' => AssetType::Cover,
        ]);
        GameAsset::factory()->create([
            'submission_id' => $submission->id,
            'uploaded_by' => $verified->id,
            'asset_type' => AssetType::Screenshot,
        ]);

        $indicators = ClassificationIndicator::query()->where('is_active', true)->orderBy('sort_order')->get();
        $this->withToken($verifiedToken)
            ->putJson("/api/v1/developer/submissions/{$submission->id}/declaration", [
                'confirmed_accurate' => true,
                'details' => $indicators->map(fn (ClassificationIndicator $indicator) => [
                    'indicator_id' => $indicator->id,
                    'is_present' => false,
                    'severity' => 'none',
                ])->values()->all(),
            ])
            ->assertOk();

        // Submit succeeds (200) -> status: submitted
        $this->withToken($verifiedToken)
            ->postJson("/api/v1/developer/submissions/{$submission->id}/submit")
            ->assertOk()
            ->assertJsonPath('data.status', 'submitted');

        $this->assertDatabaseHas('submissions', [
            'id' => $submission->id,
            'status' => SubmissionStatus::Submitted->value,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $verified->id,
            'action' => 'developer.submission_submitted',
            'auditable_id' => $submission->id,
        ]);

        // Re-submitting already submitted record returns 409 INVALID_STATUS_TRANSITION
        $this->withToken($verifiedToken)
            ->postJson("/api/v1/developer/submissions/{$submission->id}/submit")
            ->assertStatus(409)
            ->assertJsonPath('code', 'INVALID_STATUS_TRANSITION');

        // Updating declaration after submit returns 409 SUBMISSION_LOCKED
        $this->withToken($verifiedToken)
            ->putJson("/api/v1/developer/submissions/{$submission->id}/declaration", [
                'confirmed_accurate' => true,
                'details' => $indicators->map(fn (ClassificationIndicator $indicator) => [
                    'indicator_id' => $indicator->id,
                    'is_present' => false,
                    'severity' => 'none',
                ])->values()->all(),
            ])
            ->assertStatus(409)
            ->assertJsonPath('code', 'SUBMISSION_LOCKED');
    }

    private function createDraftWithTaxonomies(User $user): Submission
    {
        $game = Game::factory()->create([
            'developer_profile_id' => $user->developerProfile->id,
        ]);
        $game->genres()->sync(Genre::query()->take(1)->pluck('id')->all());
        $game->platforms()->sync(Platform::query()->take(1)->pluck('id')->all());

        $version = GameVersion::factory()->create([
            'game_id' => $game->id,
            'version_number' => '1.0.0',
        ]);

        return Submission::factory()->create([
            'game_version_id' => $version->id,
            'submitted_by' => $user->id,
            'status' => SubmissionStatus::Draft,
        ]);
    }
}
