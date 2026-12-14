<?php

namespace Tests\Feature\Api\V1\DeveloperSubmission;

use App\Enums\AssetType;
use App\Enums\ContentSeverity;
use App\Enums\GameReleaseStatus;
use App\Enums\SubmissionStatus;
use App\Enums\VersionUpdateType;
use App\Jobs\AnalyzeSubmissionJob;
use App\Models\AuditLog;
use App\Models\ClassificationCategory;
use App\Models\ClassificationIndicator;
use App\Models\ContentDeclaration;
use App\Models\DeclarationDetail;
use App\Models\DeveloperProfile;
use App\Models\Evaluation;
use App\Models\Game;
use App\Models\GameAsset;
use App\Models\GameVersion;
use App\Models\Genre;
use App\Models\Platform;
use App\Models\RatingDecision;
use App\Models\Submission;
use App\Models\User;
use Database\Seeders\MasterClassificationSeeder;
use Database\Seeders\MasterTaxonomySeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class GameVersionAndRevisionTest extends TestCase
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

        Storage::fake('private');
    }

    public function test_developer_can_view_game_detail_with_versions_while_blocking_non_owner_and_trashed(): void
    {
        $owner = User::factory()->verifiedDeveloper()->create();
        $owner->loadMissing('developerProfile');
        $otherDev = User::factory()->verifiedDeveloper()->create();

        $cat13 = ClassificationCategory::query()->where('code', '13+')->firstOrFail();
        $game = Game::factory()->create([
            'developer_profile_id' => $owner->developerProfile->id,
            'official_age_category_id' => $cat13->id,
            'release_status' => GameReleaseStatus::Released,
            'release_date' => '2026-12-10',
        ]);
        $genreId = Genre::query()->value('id');
        $platformId = Platform::query()->value('id');
        $game->genres()->sync([$genreId]);
        $game->platforms()->sync([$platformId]);

        $v1 = GameVersion::factory()->create([
            'game_id' => $game->id,
            'version_number' => '1.0.0',
            'update_type' => VersionUpdateType::InitialRelease,
            'is_published_version' => true,
            'published_at' => now()->subDays(2),
        ]);
        $sub1 = Submission::factory()->create([
            'game_version_id' => $v1->id,
            'submitted_by' => $owner->id,
            'attempt_number' => 1,
            'status' => SubmissionStatus::Approved,
            'submitted_at' => now()->subDays(3),
        ]);
        $eval = new Evaluation;
        $eval->forceFill([
            'submission_id' => $sub1->id,
            'evaluator_id' => User::factory()->evaluator()->create()->id,
            'recommended_category_id' => $cat13->id,
            'assessment_summary' => 'Verified.',
            'started_at' => now()->subDays(2),
            'completed_at' => now()->subDays(2),
        ])->save();

        $decision = new RatingDecision;
        $decision->forceFill([
            'submission_id' => $sub1->id,
            'evaluation_id' => $eval->id,
            'decided_by' => $eval->evaluator_id,
            'decision' => 'approved',
            'age_category_id' => $cat13->id,
            'decision_reason' => 'Memenuhi kriteria usia 13+ secara penuh.',
            'ai_agreed' => true,
            'decided_at' => now()->subDays(2),
        ])->save();

        $ownerToken = $owner->createToken('web')->plainTextToken;
        $this->withToken($ownerToken)
            ->getJson("/api/v1/developer/games/{$game->id}")
            ->assertOk()
            ->assertJsonPath('data.id', $game->id)
            ->assertJsonPath('data.release_status', 'released')
            ->assertJsonPath('data.official_age_category.code', '13+')
            ->assertJsonPath('data.versions.0.version_number', '1.0.0')
            ->assertJsonPath('data.versions.0.is_published_version', true)
            ->assertJsonPath('data.versions.0.submissions.0.rating_decisions.0.decision', 'approved');

        app('auth')->forgetGuards();
        $otherToken = $otherDev->createToken('web')->plainTextToken;
        $this->withToken($otherToken)
            ->getJson("/api/v1/developer/games/{$game->id}")
            ->assertForbidden()
            ->assertJsonPath('code', 'GAME_ACCESS_FORBIDDEN');

        $game->delete();
        app('auth')->forgetGuards();
        $this->withToken($ownerToken)
            ->getJson("/api/v1/developer/games/{$game->id}")
            ->assertNotFound();
    }

    public function test_revision_creation_clones_assets_and_declaration_immutably_and_blocks_duplicates(): void
    {
        $owner = User::factory()->verifiedDeveloper()->create();
        $owner->loadMissing('developerProfile');
        $pendingOwner = User::factory()->player()->create();
        DeveloperProfile::factory()->create([
            'user_id' => $pendingOwner->id,
            'contact_email' => $pendingOwner->email,
        ]);
        $pendingOwner->loadMissing('developerProfile');

        $game = Game::factory()->create(['developer_profile_id' => $owner->developerProfile->id]);
        $version = GameVersion::factory()->create(['game_id' => $game->id, 'version_number' => '1.0.0']);
        $parentSub = Submission::factory()->create([
            'game_version_id' => $version->id,
            'submitted_by' => $owner->id,
            'attempt_number' => 1,
            'status' => SubmissionStatus::RevisionRequired,
            'submitted_at' => now()->subDay(),
        ]);

        Storage::disk('private')->put("submissions/{$parentSub->id}/cover.png", 'fake-cover-bytes');
        GameAsset::factory()->create([
            'submission_id' => $parentSub->id,
            'uploaded_by' => $owner->id,
            'asset_type' => AssetType::Cover,
            'storage_disk' => 'private',
            'storage_key' => "submissions/{$parentSub->id}/cover.png",
            'original_filename' => 'cover.png',
            'mime_type' => 'image/png',
            'file_size_bytes' => 16,
        ]);
        $softDeletedAsset = GameAsset::factory()->create([
            'submission_id' => $parentSub->id,
            'uploaded_by' => $owner->id,
            'asset_type' => AssetType::Screenshot,
            'storage_disk' => 'private',
            'storage_key' => "submissions/{$parentSub->id}/trashed.png",
        ]);
        $softDeletedAsset->delete();

        $indicator = ClassificationIndicator::query()->where('is_active', true)->firstOrFail();
        $declaration = ContentDeclaration::create([
            'submission_id' => $parentSub->id,
            'declared_by' => $owner->id,
            'additional_notes' => 'Perlu perbaikan screenshot.',
            'confirmed_accurate' => true,
            'declared_at' => now()->subDay(),
        ]);
        DeclarationDetail::create([
            'content_declaration_id' => $declaration->id,
            'indicator_id' => $indicator->id,
            'is_present' => true,
            'severity' => ContentSeverity::Mild,
            'developer_notes' => 'Pertarungan pedang.',
        ]);

        // Pending studio cannot create revision on a revision_required game
        $pendingGame = Game::factory()->create(['developer_profile_id' => $pendingOwner->developerProfile->id]);
        $pendingVersion = GameVersion::factory()->create(['game_id' => $pendingGame->id]);
        $pendingSub = Submission::factory()->create([
            'game_version_id' => $pendingVersion->id,
            'submitted_by' => $pendingOwner->id,
            'status' => SubmissionStatus::RevisionRequired,
        ]);

        $pendingToken = $pendingOwner->createToken('web')->plainTextToken;
        $this->withToken($pendingToken)
            ->postJson("/api/v1/developer/submissions/{$pendingSub->id}/revisions")
            ->assertForbidden()
            ->assertJsonPath('code', 'DEVELOPER_NOT_VERIFIED');

        app('auth')->forgetGuards();
        $ownerToken = $owner->createToken('web')->plainTextToken;

        $response = $this->withToken($ownerToken)
            ->postJson("/api/v1/developer/submissions/{$parentSub->id}/revisions")
            ->assertCreated()
            ->assertJsonPath('data.parent_submission_id', $parentSub->id)
            ->assertJsonPath('data.attempt_number', 2)
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.content_declaration.confirmed_accurate', false);

        $childId = (int) $response->json('data.id');
        $childAssets = GameAsset::query()->where('submission_id', $childId)->get();
        $this->assertCount(1, $childAssets);
        $this->assertNotSame("submissions/{$parentSub->id}/cover.png", $childAssets->first()->storage_key);
        Storage::disk('private')->assertExists($childAssets->first()->storage_key);
        Storage::disk('private')->assertExists("submissions/{$parentSub->id}/cover.png");

        // Duplicate revision creation blocked with 409 REVISION_ALREADY_EXISTS
        $this->withToken($ownerToken)
            ->postJson("/api/v1/developer/submissions/{$parentSub->id}/revisions")
            ->assertStatus(409)
            ->assertJsonPath('code', 'REVISION_ALREADY_EXISTS');

        // Hard-deleting child revision draft keeps parent Attempt #1 and version intact
        $this->withToken($ownerToken)
            ->deleteJson("/api/v1/developer/submissions/{$childId}")
            ->assertOk();

        $this->assertDatabaseMissing('submissions', ['id' => $childId]);
        $this->assertDatabaseHas('submissions', ['id' => $parentSub->id, 'status' => 'revision_required']);
        Storage::disk('private')->assertExists("submissions/{$parentSub->id}/cover.png");

        // Audit log recorded
        $this->assertTrue(AuditLog::query()->where('action', 'developer.revision_created')->exists());
    }

    public function test_version_creation_rule08_differentiation_and_rule03_release_visibility(): void
    {
        Bus::fake();

        $owner = User::factory()->verifiedDeveloper()->create();
        $owner->loadMissing('developerProfile');
        $genreId = Genre::query()->value('id');
        $platformId = Platform::query()->value('id');
        $cat13 = ClassificationCategory::query()->where('code', '13+')->firstOrFail();

        // Unclassified game cannot toggle release_status to released or create minor_patch
        $game = Game::factory()->create([
            'developer_profile_id' => $owner->developerProfile->id,
            'title' => 'Garuda Taktik',
            'slug' => 'garuda-taktik',
            'official_age_category_id' => null,
            'release_status' => GameReleaseStatus::Unreleased,
        ]);
        $game->genres()->sync([$genreId]);
        $game->platforms()->sync([$platformId]);

        $v1 = GameVersion::factory()->create([
            'game_id' => $game->id,
            'version_number' => '1.0.0',
            'update_type' => VersionUpdateType::InitialRelease,
            'is_published_version' => false,
        ]);
        $sub1 = Submission::factory()->create([
            'game_version_id' => $v1->id,
            'submitted_by' => $owner->id,
            'attempt_number' => 1,
            'status' => SubmissionStatus::Rejected,
            'submitted_at' => now()->subDays(2),
        ]);

        $token = $owner->createToken('web')->plainTextToken;

        // 409 when switching unclassified game to released
        $this->withToken($token)
            ->patchJson("/api/v1/developer/games/{$game->id}/release-status", [
                'release_status' => 'released',
            ])
            ->assertStatus(409)
            ->assertJsonPath('code', 'GAME_NOT_CLASSIFIED');

        // 422 when selecting initial_release or minor_patch without approved version
        $this->withToken($token)
            ->postJson("/api/v1/developer/games/{$game->id}/versions", [
                'version_number' => '1.1.0',
                'update_type' => 'initial_release',
                'changelog' => 'Trying initial release type again.',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['update_type']);

        $this->withToken($token)
            ->postJson("/api/v1/developer/games/{$game->id}/versions", [
                'version_number' => '1.0.1',
                'update_type' => 'minor_patch',
                'changelog' => 'Patch tanpa versi terklasifikasi.',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['update_type']);

        // Now mark v1 approved & published
        $game->forceFill(['official_age_category_id' => $cat13->id])->save();
        $v1->forceFill(['is_published_version' => true, 'published_at' => now()->subDay()])->save();
        $sub1->forceFill(['status' => SubmissionStatus::Approved])->save();

        Storage::disk('private')->put("submissions/{$sub1->id}/cover.png", 'cover-bytes');
        Storage::disk('private')->put("submissions/{$sub1->id}/shot.png", 'shot-bytes');
        GameAsset::factory()->create([
            'submission_id' => $sub1->id,
            'uploaded_by' => $owner->id,
            'asset_type' => AssetType::Cover,
            'storage_disk' => 'private',
            'storage_key' => "submissions/{$sub1->id}/cover.png",
        ]);
        GameAsset::factory()->create([
            'submission_id' => $sub1->id,
            'uploaded_by' => $owner->id,
            'asset_type' => AssetType::Screenshot,
            'storage_disk' => 'private',
            'storage_key' => "submissions/{$sub1->id}/shot.png",
        ]);
        $decl = ContentDeclaration::create([
            'submission_id' => $sub1->id,
            'declared_by' => $owner->id,
            'confirmed_accurate' => true,
            'declared_at' => now()->subDay(),
        ]);
        foreach (ClassificationIndicator::query()->where('is_active', true)->pluck('id') as $indId) {
            DeclarationDetail::create([
                'content_declaration_id' => $decl->id,
                'indicator_id' => $indId,
                'is_present' => false,
                'severity' => ContentSeverity::None,
            ]);
        }

        // Toggle released succeeds and sets release_date
        $this->withToken($token)
            ->patchJson("/api/v1/developer/games/{$game->id}/release-status", [
                'release_status' => 'released',
            ])
            ->assertOk()
            ->assertJsonPath('data.release_status', 'released');

        // Create Minor Patch v1.0.1 (clones assets & declaration with confirmed_accurate = false)
        $patchRes = $this->withToken($token)
            ->postJson("/api/v1/developer/games/{$game->id}/versions", [
                'version_number' => '1.0.1',
                'update_type' => 'minor_patch',
                'changelog' => 'Perbaikan bug crash pada layar opsi audio.',
            ])
            ->assertCreated()
            ->assertJsonPath('data.game_version.update_type', 'minor_patch')
            ->assertJsonPath('data.status', 'draft');

        $patchSubId = (int) $patchRes->json('data.id');

        // Creating another version while v1.0.1 draft is active fails with 409
        $this->withToken($token)
            ->postJson("/api/v1/developer/games/{$game->id}/versions", [
                'version_number' => '2.0.0',
                'update_type' => 'content_update',
                'changelog' => 'Parallel update should be rejected.',
            ])
            ->assertStatus(409)
            ->assertJsonPath('code', 'ACTIVE_SUBMISSION_IN_PROGRESS');

        // RULE-03: Changing title while game is published/released is rejected with 409
        $this->withToken($token)
            ->patchJson("/api/v1/developer/submissions/{$patchSubId}", [
                'title' => 'Judul Baru Ilegal',
            ])
            ->assertStatus(409)
            ->assertJsonPath('code', 'PUBLISHED_GAME_TITLE_LOCKED');

        // Confirm declaration on v1.0.1 and submit -> fast-tracks to WaitingForReview without AI job!
        $allDetails = ClassificationIndicator::query()
            ->where('is_active', true)
            ->pluck('id')
            ->map(fn ($id): array => ['indicator_id' => $id, 'is_present' => false, 'severity' => 'none'])
            ->all();

        $this->withToken($token)
            ->putJson("/api/v1/developer/submissions/{$patchSubId}/declaration", [
                'confirmed_accurate' => true,
                'details' => $allDetails,
            ])
            ->assertOk();

        $this->withToken($token)
            ->postJson("/api/v1/developer/submissions/{$patchSubId}/submit")
            ->assertOk()
            ->assertJsonPath('data.status', 'waiting_for_review');

        Bus::assertNotDispatched(AnalyzeSubmissionJob::class);
        $this->assertTrue(AuditLog::query()->where('action', 'system.minor_patch_fast_tracked')->exists());

        // Verify v1.0.0 stayed published & game stayed released during v1.0.1 review (RULE-03)
        $this->assertTrue((bool) $v1->fresh()->is_published_version);
        $this->assertSame(GameReleaseStatus::Released, $game->fresh()->release_status);
        $this->assertSame($cat13->id, $game->fresh()->official_age_category_id);

        // Move v1.0.1 to approved manually so we can test ContentUpdate v2.0.0 dispatches AI job
        Submission::query()->whereKey($patchSubId)->update(['status' => SubmissionStatus::Approved->value]);

        $majorRes = $this->withToken($token)
            ->postJson("/api/v1/developer/games/{$game->id}/versions", [
                'version_number' => '2.0.0',
                'update_type' => 'content_update',
                'changelog' => 'Penambahan 3 bab cerita baru dan pertarungan bos.',
            ])
            ->assertCreated()
            ->assertJsonPath('data.game_version.update_type', 'content_update');

        $majorSubId = (int) $majorRes->json('data.id');

        $this->withToken($token)
            ->putJson("/api/v1/developer/submissions/{$majorSubId}/declaration", [
                'confirmed_accurate' => true,
                'details' => $allDetails,
            ])
            ->assertOk();

        $this->withToken($token)
            ->postJson("/api/v1/developer/submissions/{$majorSubId}/submit")
            ->assertOk()
            ->assertJsonPath('data.status', 'submitted');

        Bus::assertDispatched(AnalyzeSubmissionJob::class, fn ($job) => $job->submissionId === $majorSubId);
    }

    public function test_asset_copy_cleans_up_newly_written_files_if_later_copy_fails(): void
    {
        $owner = User::factory()->verifiedDeveloper()->create();
        $owner->loadMissing('developerProfile');

        $game = Game::factory()->create(['developer_profile_id' => $owner->developerProfile->id]);
        $version = GameVersion::factory()->create(['game_id' => $game->id]);
        $parentSub = Submission::factory()->create([
            'game_version_id' => $version->id,
            'submitted_by' => $owner->id,
            'status' => SubmissionStatus::RevisionRequired,
        ]);

        Storage::disk('private')->put("submissions/{$parentSub->id}/first.png", 'bytes-1');
        GameAsset::factory()->create([
            'submission_id' => $parentSub->id,
            'uploaded_by' => $owner->id,
            'asset_type' => AssetType::Cover,
            'storage_disk' => 'private',
            'storage_key' => "submissions/{$parentSub->id}/first.png",
        ]);
        // Second asset points to a missing physical file to force failure mid-loop
        GameAsset::factory()->create([
            'submission_id' => $parentSub->id,
            'uploaded_by' => $owner->id,
            'asset_type' => AssetType::Screenshot,
            'storage_disk' => 'private',
            'storage_key' => "submissions/{$parentSub->id}/missing.png",
        ]);

        $token = $owner->createToken('web')->plainTextToken;
        $this->withToken($token)
            ->postJson("/api/v1/developer/submissions/{$parentSub->id}/revisions")
            ->assertStatus(409)
            ->assertJsonPath('code', 'ASSET_SOURCE_MISSING');

        // Ensure first.png copy was rolled back cleanly (only parentSub's first.png remains)
        $allFiles = Storage::disk('private')->allFiles();
        $this->assertSame(["submissions/{$parentSub->id}/first.png"], $allFiles);
        $this->assertDatabaseCount('submissions', 1);
    }
}
