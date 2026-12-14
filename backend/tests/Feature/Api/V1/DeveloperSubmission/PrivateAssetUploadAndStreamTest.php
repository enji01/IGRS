<?php

namespace Tests\Feature\Api\V1\DeveloperSubmission;

use App\Enums\AssetType;
use App\Enums\SubmissionStatus;
use App\Models\Game;
use App\Models\GameAsset;
use App\Models\GameVersion;
use App\Models\Submission;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PrivateAssetUploadAndStreamTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RoleSeeder::class);
        Storage::fake('private');
    }

    public function test_upload_rejects_svg_and_disguised_mimes_and_derives_extension_from_finfo(): void
    {
        $developer = User::factory()->verifiedDeveloper()->create();
        $developer->loadMissing('developerProfile');
        $submission = $this->createSubmissionForUser($developer, SubmissionStatus::Draft);
        $token = $developer->createToken('web')->plainTextToken;

        // 1. Reject SVG masquerading as cover image
        $svgFile = UploadedFile::fake()->createWithContent(
            'evil.svg',
            '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
        );
        $this->withToken($token)
            ->postJson("/api/v1/developer/submissions/{$submission->id}/assets", [
                'asset_type' => AssetType::Cover->value,
                'file' => $svgFile,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['file']);

        // 2. Reject HTML disguised as PDF document
        $fakePdf = UploadedFile::fake()->createWithContent(
            'manual.pdf',
            '<!DOCTYPE html><html><body>XSS</body></html>'
        );
        $this->withToken($token)
            ->postJson("/api/v1/developer/submissions/{$submission->id}/assets", [
                'asset_type' => AssetType::Document->value,
                'file' => $fakePdf,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['file']);

        // 3. Valid raster image with forged .exe extension must store .jpg (finfo), sanitize filename, and hide storage_key
        $validRaster = UploadedFile::fake()->image("../../../shell\x00cover.exe", 640, 360);
        $uploadResponse = $this->withToken($token)
            ->postJson("/api/v1/developer/submissions/{$submission->id}/assets", [
                'asset_type' => AssetType::Cover->value,
                'file' => $validRaster,
                'sort_order' => 1,
            ]);

        $uploadResponse->assertCreated()
            ->assertJsonPath('data.asset_type', 'cover')
            ->assertJsonPath('data.mime_type', 'image/jpeg')
            ->assertJsonMissingPath('data.storage_key')
            ->assertJsonMissingPath('data.storage_disk');

        $assetId = (int) $uploadResponse->json('data.id');
        $asset = GameAsset::query()->findOrFail($assetId);

        $this->assertStringEndsWith('.jpg', $asset->storage_key);
        $this->assertStringNotContainsString("\x00", $asset->original_filename);
        $this->assertStringNotContainsString('..', $asset->original_filename);
        Storage::disk('private')->assertExists($asset->storage_key);

        // 4. Enforces Cover quota (max 1) with 409 ASSET_LIMIT_REACHED
        $secondCover = UploadedFile::fake()->image('cover2.png', 640, 360);
        $this->withToken($token)
            ->postJson("/api/v1/developer/submissions/{$submission->id}/assets", [
                'asset_type' => AssetType::Cover->value,
                'file' => $secondCover,
            ])
            ->assertStatus(409)
            ->assertJsonPath('code', 'ASSET_LIMIT_REACHED');
    }

    public function test_delete_asset_prevents_cross_submission_idor_and_purges_file_after_commit(): void
    {
        $developer = User::factory()->verifiedDeveloper()->create();
        $developer->loadMissing('developerProfile');
        $submissionA = $this->createSubmissionForUser($developer, SubmissionStatus::Draft);
        $submissionB = $this->createSubmissionForUser($developer, SubmissionStatus::Draft);
        $token = $developer->createToken('web')->plainTextToken;

        $uploadResponse = $this->withToken($token)
            ->postJson("/api/v1/developer/submissions/{$submissionB->id}/assets", [
                'asset_type' => AssetType::Document->value,
                'file' => UploadedFile::fake()->createWithContent('gdd.pdf', "%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF"),
            ])
            ->assertCreated();

        $assetId = (int) $uploadResponse->json('data.id');
        $asset = GameAsset::query()->findOrFail($assetId);
        Storage::disk('private')->assertExists($asset->storage_key);

        // Cross-submission delete IDOR attempt (submissionA trying to delete submissionB's asset) -> 404
        $this->withToken($token)
            ->deleteJson("/api/v1/developer/submissions/{$submissionA->id}/assets/{$assetId}")
            ->assertNotFound();
        $this->assertDatabaseHas('game_assets', ['id' => $assetId]);
        Storage::disk('private')->assertExists($asset->storage_key);

        // Legitimate delete removes DB row, deletes disk file, and writes audit log
        $this->withToken($token)
            ->deleteJson("/api/v1/developer/submissions/{$submissionB->id}/assets/{$assetId}")
            ->assertOk();

        $this->assertDatabaseMissing('game_assets', ['id' => $assetId]);
        Storage::disk('private')->assertMissing($asset->storage_key);
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $developer->id,
            'action' => 'developer.asset_deleted',
            'auditable_id' => $assetId,
        ]);
    }

    public function test_stream_policy_enforces_evaluator_draft_privacy_and_security_headers(): void
    {
        $owner = User::factory()->verifiedDeveloper()->create();
        $owner->loadMissing('developerProfile');
        $otherDeveloper = User::factory()->verifiedDeveloper()->create();
        $evaluator = User::factory()->evaluator()->create();
        $admin = User::factory()->admin()->create();
        $player = User::factory()->player()->create();

        $draftSubmission = $this->createSubmissionForUser($owner, SubmissionStatus::Draft);
        $submittedSubmission = $this->createSubmissionForUser($owner, SubmissionStatus::Submitted);

        $ownerToken = $owner->createToken('web')->plainTextToken;

        $draftUpload = $this->withToken($ownerToken)
            ->postJson("/api/v1/developer/submissions/{$draftSubmission->id}/assets", [
                'asset_type' => AssetType::Screenshot->value,
                'file' => UploadedFile::fake()->image('draft_shot.png', 320, 180),
            ])
            ->assertCreated();
        $draftAssetId = (int) $draftUpload->json('data.id');

        $submittedKey = "submissions/{$submittedSubmission->id}/submitted-shot.png";
        $fakeSubmittedFile = UploadedFile::fake()->image('sub.png', 320, 180);
        $pngBinary = file_get_contents($fakeSubmittedFile->getRealPath());
        Storage::disk('private')->put($submittedKey, $pngBinary ?: 'pngbytes');
        $submittedAsset = GameAsset::factory()->create([
            'submission_id' => $submittedSubmission->id,
            'uploaded_by' => $owner->id,
            'asset_type' => AssetType::Screenshot,
            'storage_disk' => 'private',
            'storage_key' => $submittedKey,
            'mime_type' => 'image/png',
            'file_size_bytes' => strlen($pngBinary ?: 'pngbytes'),
        ]);

        // Owner CAN stream own Draft asset with mandatory security headers and HTTP 206 Range support
        $ownerStream = $this->withToken($ownerToken)
            ->get("/api/v1/assets/{$draftAssetId}")
            ->assertOk();
        $this->assertSame('nosniff', $ownerStream->headers->get('X-Content-Type-Options'));
        $this->assertStringContainsString('no-store', (string) $ownerStream->headers->get('Cache-Control'));

        $rangeResponse = $this
            ->get("/api/v1/assets/{$draftAssetId}", [
                'Authorization' => "Bearer {$ownerToken}",
                'Range' => 'bytes=0-9',
            ])
            ->assertStatus(206);
        $this->assertStringStartsWith('bytes 0-9/', (string) $rangeResponse->headers->get('Content-Range'));

        // Submitted submission rejects asset upload and deletion with 409 SUBMISSION_LOCKED
        $this->withToken($ownerToken)
            ->postJson("/api/v1/developer/submissions/{$submittedSubmission->id}/assets", [
                'asset_type' => AssetType::Cover->value,
                'file' => UploadedFile::fake()->image('locked.png', 320, 180),
            ])
            ->assertStatus(409)
            ->assertJsonPath('code', 'SUBMISSION_LOCKED');

        $this->withToken($ownerToken)
            ->deleteJson("/api/v1/developer/submissions/{$submittedSubmission->id}/assets/{$submittedAsset->id}")
            ->assertStatus(409)
            ->assertJsonPath('code', 'SUBMISSION_LOCKED');

        // Opsi 10A: Evaluator CANNOT stream Draft asset (403), CAN stream Submitted asset (200)
        app('auth')->forgetGuards();
        $evalToken = $evaluator->createToken('web')->plainTextToken;
        $this->withToken($evalToken)
            ->getJson("/api/v1/assets/{$draftAssetId}")
            ->assertForbidden()
            ->assertJsonPath('code', 'ASSET_ACCESS_FORBIDDEN');
        $this->withToken($evalToken)
            ->get("/api/v1/assets/{$submittedAsset->id}")
            ->assertOk();

        // Admin CAN stream
        app('auth')->forgetGuards();
        $adminToken = $admin->createToken('web')->plainTextToken;
        $this->withToken($adminToken)
            ->get("/api/v1/assets/{$draftAssetId}")
            ->assertOk();

        // Unrelated Player and another Developer are DENIED (403)
        foreach ([$player, $otherDeveloper] as $outsider) {
            app('auth')->forgetGuards();
            $outsiderToken = $outsider->createToken('web')->plainTextToken;
            $this->withToken($outsiderToken)
                ->getJson("/api/v1/assets/{$submittedAsset->id}")
                ->assertForbidden()
                ->assertJsonPath('code', 'ASSET_ACCESS_FORBIDDEN');
        }
    }

    private function createSubmissionForUser(User $user, SubmissionStatus $status): Submission
    {
        $game = Game::factory()->create([
            'developer_profile_id' => $user->developerProfile->id,
        ]);
        $version = GameVersion::factory()->create([
            'game_id' => $game->id,
        ]);

        return Submission::factory()->create([
            'game_version_id' => $version->id,
            'submitted_by' => $user->id,
            'status' => $status,
            'submitted_at' => $status === SubmissionStatus::Draft ? null : now(),
        ]);
    }
}
