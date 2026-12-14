<?php

namespace Tests\Unit\Services;

use App\Enums\AssetType;
use App\Enums\ContentSeverity;
use App\Enums\DeveloperVerificationStatus;
use App\Enums\SubmissionStatus;
use App\Enums\VersionUpdateType;
use App\Models\ClassificationIndicator;
use App\Models\ContentDeclaration;
use App\Models\DeclarationDetail;
use App\Models\Game;
use App\Models\GameAsset;
use App\Models\GameVersion;
use App\Models\Genre;
use App\Models\Platform;
use App\Models\Submission;
use App\Models\User;
use App\Services\GameSubmissionService;
use Database\Seeders\MasterClassificationSeeder;
use Database\Seeders\MasterTaxonomySeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

class GameSubmissionServiceTest extends TestCase
{
    use RefreshDatabase;

    private GameSubmissionService $service;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([
            RoleSeeder::class,
            MasterTaxonomySeeder::class,
            MasterClassificationSeeder::class,
        ]);

        $this->service = app(GameSubmissionService::class);
    }

    public function test_create_draft_generates_unique_bounded_slug_and_records_audit_log(): void
    {
        $developer = User::factory()->verifiedDeveloper()->create();
        $developer->loadMissing('developerProfile');
        $genres = Genre::query()->orderBy('name')->take(2)->pluck('id')->all();
        $platforms = Platform::query()->orderBy('name')->take(1)->pluck('id')->all();

        $firstSubmission = $this->service->createDraft($developer, [
            'title' => 'Nusantara Chronicles',
            'description' => 'Sebuah petualangan RPG nusantara yang kaya cerita dan eksplorasi.',
            'publisher_name' => 'Garuda Publisher',
            'game_mode' => 'single_player',
            'primary_language' => 'Indonesian',
            'genre_ids' => $genres,
            'platform_ids' => $platforms,
            'version_number' => '1.0.0',
            'changelog' => 'Initial build',
        ]);

        $secondSubmission = $this->service->createDraft($developer, [
            'title' => 'Nusantara Chronicles',
            'description' => 'Versi terpisah untuk eksperimen cerita epik nusantara.',
            'game_mode' => 'both',
            'primary_language' => 'Indonesian',
            'genre_ids' => $genres,
            'platform_ids' => $platforms,
        ]);

        $nonAsciiTitle = str_repeat('★', 20);
        $fallbackSubmission = $this->service->createDraft($developer, [
            'title' => $nonAsciiTitle,
            'description' => 'Judul simbol penuh untuk menguji fallback slug server.',
            'game_mode' => 'multiplayer',
            'primary_language' => 'English',
            'genre_ids' => $genres,
            'platform_ids' => $platforms,
        ]);

        $this->assertSame(SubmissionStatus::Draft, $firstSubmission->status);
        $this->assertSame(1, $firstSubmission->attempt_number);
        $this->assertSame(VersionUpdateType::InitialRelease, $firstSubmission->gameVersion->update_type);
        $this->assertSame('nusantara-chronicles', $firstSubmission->gameVersion->game->slug);
        $this->assertSame('nusantara-chronicles-2', $secondSubmission->gameVersion->game->slug);
        $this->assertSame('game', $fallbackSubmission->gameVersion->game->slug);
        $this->assertLessThanOrEqual(220, strlen($fallbackSubmission->gameVersion->game->slug));

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $developer->id,
            'action' => 'developer.draft_created',
            'auditable_type' => Submission::class,
            'auditable_id' => $firstSubmission->id,
        ]);
    }

    public function test_delete_draft_hard_deletes_reverse_fk_logs_audit_and_purges_private_files(): void
    {
        Storage::fake('private');

        $owner = User::factory()->verifiedDeveloper()->create();
        $owner->loadMissing('developerProfile');
        $genres = Genre::query()->take(1)->pluck('id')->all();
        $platforms = Platform::query()->take(1)->pluck('id')->all();

        $game = Game::factory()->create([
            'developer_profile_id' => $owner->developerProfile->id,
            'title' => 'Draft Hapus Permanen',
            'slug' => 'draft-hapus-permanen',
        ]);
        $game->genres()->sync($genres);
        $game->platforms()->sync($platforms);

        $version = GameVersion::factory()->create([
            'game_id' => $game->id,
            'version_number' => '1.0.0',
        ]);

        $submission = Submission::factory()->create([
            'game_version_id' => $version->id,
            'submitted_by' => $owner->id,
            'status' => SubmissionStatus::Draft,
        ]);

        $storageKey = "submissions/{$submission->id}/".Str::uuid().'.png';
        Storage::disk('private')->put($storageKey, 'fake-png-binary');

        $asset = GameAsset::factory()->create([
            'submission_id' => $submission->id,
            'uploaded_by' => $owner->id,
            'asset_type' => AssetType::Cover,
            'storage_disk' => 'private',
            'storage_key' => $storageKey,
        ]);
        // Also simulate a soft-deleted asset lingering under the draft submission.
        $asset->delete();

        $indicator = ClassificationIndicator::query()->where('is_active', true)->firstOrFail();
        $declaration = ContentDeclaration::factory()->create([
            'submission_id' => $submission->id,
            'declared_by' => $owner->id,
            'confirmed_accurate' => false,
        ]);
        $detail = new DeclarationDetail;
        $detail->content_declaration_id = $declaration->id;
        $detail->indicator_id = $indicator->id;
        $detail->is_present = false;
        $detail->severity = ContentSeverity::None;
        $detail->save();

        $this->service->deleteDraft($owner, $submission);

        $this->assertDatabaseMissing('declaration_details', ['id' => $detail->id]);
        $this->assertDatabaseMissing('content_declarations', ['id' => $declaration->id]);
        $this->assertDatabaseMissing('game_assets', ['id' => $asset->id]);
        $this->assertDatabaseMissing('submissions', ['id' => $submission->id]);
        $this->assertDatabaseMissing('game_versions', ['id' => $version->id]);
        $this->assertDatabaseMissing('games', ['id' => $game->id]);
        $this->assertDatabaseMissing('game_genre', ['game_id' => $game->id]);
        $this->assertDatabaseMissing('game_platform', ['game_id' => $game->id]);
        Storage::disk('private')->assertMissing($storageKey);

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $owner->id,
            'action' => 'developer.draft_deleted',
            'auditable_type' => Submission::class,
            'auditable_id' => $submission->id,
        ]);
    }

    public function test_delete_draft_rejects_non_draft_submission_with_409(): void
    {
        $owner = User::factory()->verifiedDeveloper()->create();
        $owner->loadMissing('developerProfile');

        $game = Game::factory()->create([
            'developer_profile_id' => $owner->developerProfile->id,
        ]);
        $version = GameVersion::factory()->create(['game_id' => $game->id]);
        $submission = Submission::factory()->create([
            'game_version_id' => $version->id,
            'submitted_by' => $owner->id,
            'status' => SubmissionStatus::Submitted,
            'submitted_at' => now(),
        ]);

        try {
            $this->service->deleteDraft($owner, $submission);
            $this->fail('Expected 409 DRAFT_DELETE_FORBIDDEN when deleting submitted entry.');
        } catch (HttpResponseException $exception) {
            $payload = json_decode((string) $exception->getResponse()->getContent(), true);
            $this->assertSame(409, $exception->getResponse()->getStatusCode());
            $this->assertSame('DRAFT_DELETE_FORBIDDEN', $payload['code'] ?? null);
        }

        $this->assertDatabaseHas('submissions', ['id' => $submission->id]);
    }

    public function test_submit_transitions_verified_complete_draft_and_rejects_unverified_toctou(): void
    {
        $owner = User::factory()->verifiedDeveloper()->create();
        $owner->loadMissing('developerProfile');
        $genres = Genre::query()->take(1)->pluck('id')->all();
        $platforms = Platform::query()->take(1)->pluck('id')->all();

        $game = Game::factory()->create([
            'developer_profile_id' => $owner->developerProfile->id,
        ]);
        $game->genres()->sync($genres);
        $game->platforms()->sync($platforms);

        $version = GameVersion::factory()->create(['game_id' => $game->id]);
        $submission = Submission::factory()->create([
            'game_version_id' => $version->id,
            'submitted_by' => $owner->id,
            'status' => SubmissionStatus::Draft,
        ]);

        GameAsset::factory()->create([
            'submission_id' => $submission->id,
            'uploaded_by' => $owner->id,
            'asset_type' => AssetType::Cover,
        ]);
        GameAsset::factory()->create([
            'submission_id' => $submission->id,
            'uploaded_by' => $owner->id,
            'asset_type' => AssetType::Screenshot,
        ]);

        $declaration = ContentDeclaration::factory()->create([
            'submission_id' => $submission->id,
            'declared_by' => $owner->id,
            'confirmed_accurate' => true,
        ]);
        foreach (ClassificationIndicator::query()->where('is_active', true)->get() as $indicator) {
            $detail = new DeclarationDetail;
            $detail->content_declaration_id = $declaration->id;
            $detail->indicator_id = $indicator->id;
            $detail->is_present = false;
            $detail->severity = ContentSeverity::None;
            $detail->save();
        }

        $submitted = $this->service->submit($owner, $submission);

        $this->assertSame(SubmissionStatus::Submitted, $submitted->status);
        $this->assertNotNull($submitted->submitted_at);
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $owner->id,
            'action' => 'developer.submission_submitted',
            'auditable_id' => $submission->id,
        ]);

        // TOCTOU check: revoking developer verification status inside DB before submit() triggers 403 DEVELOPER_NOT_VERIFIED
        $draftAgain = Submission::factory()->create([
            'game_version_id' => $version->id,
            'submitted_by' => $owner->id,
            'attempt_number' => 2,
            'status' => SubmissionStatus::Draft,
        ]);
        $owner->developerProfile->verification_status = DeveloperVerificationStatus::Rejected;
        $owner->developerProfile->rejection_reason = 'License revoked before submission lock.';
        $owner->developerProfile->save();

        try {
            $this->service->submit($owner, $draftAgain);
            $this->fail('Expected 403 DEVELOPER_NOT_VERIFIED when verification status was revoked.');
        } catch (HttpResponseException $exception) {
            $payload = json_decode((string) $exception->getResponse()->getContent(), true);
            $this->assertSame(403, $exception->getResponse()->getStatusCode());
            $this->assertSame('DEVELOPER_NOT_VERIFIED', $payload['code'] ?? null);
        }
    }
}
