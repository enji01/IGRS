<?php

namespace Tests\Feature\Api\V1\Notification;

use App\Enums\SubmissionStatus;
use App\Enums\VersionUpdateType;
use App\Models\ClassificationCategory;
use App\Models\ClassificationIndicator;
use App\Models\ContentDeclaration;
use App\Models\DeclarationDetail;
use App\Models\Game;
use App\Models\GameAsset;
use App\Models\GameVersion;
use App\Models\Genre;
use App\Models\InAppNotification;
use App\Models\Platform;
use App\Models\Role;
use App\Models\Submission;
use App\Models\User;
use App\Services\AiPreRatingService;
use App\Services\InAppNotificationService;
use Database\Seeders\MasterClassificationSeeder;
use Database\Seeders\MasterTaxonomySeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class NotificationWorkflowTest extends TestCase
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

    public function test_notification_endpoints_enforce_auth_ownership_and_read_state(): void
    {
        $this->getJson('/api/v1/notifications')->assertUnauthorized();

        $userA = User::factory()->player()->create();
        $userB = User::factory()->player()->create();

        /** @var InAppNotificationService $notifService */
        $notifService = app(InAppNotificationService::class);
        $n1 = $notifService->notifyUser($userA->id, 'ai_analysis_completed', 'AI Selesai', 'Hasil pra-rating tersedia.', '/developer/submissions/10');
        $n2 = $notifService->notifyUser($userA->id, 'decision_approved', 'Klasifikasi Terbit', 'Disetujui.', '/developer/submissions/10');
        // Unsafe action URL must be sanitized to null
        $n3 = $notifService->notifyUser($userB->id, 'test_event', 'Milik B', 'Pesan rahasia B.', ' //evil.example/phish');
        $n4 = $notifService->notifyUser($userB->id, 'test_event_2', 'Milik B 2', 'Pesan 2.', "/\\evil.example\r\n");

        $this->assertNull($n3->action_url);
        $this->assertNull($n4->action_url);
        $this->assertSame('/developer/submissions/10', $n1->action_url);

        $tokenA = $userA->createToken('web')->plainTextToken;

        $this->withToken($tokenA)
            ->getJson('/api/v1/notifications')
            ->assertOk()
            ->assertJsonPath('meta.unread_count', 2)
            ->assertJsonCount(2, 'data');

        // Cross-user isolation: userA cannot mark userB's notification read
        $this->withToken($tokenA)
            ->patchJson("/api/v1/notifications/{$n3->id}/read")
            ->assertForbidden()
            ->assertJsonPath('code', 'NOTIFICATION_ACCESS_FORBIDDEN');

        // Owner marks n1 read -> unread_count becomes 1
        $this->withToken($tokenA)
            ->patchJson("/api/v1/notifications/{$n1->id}/read")
            ->assertOk()
            ->assertJsonPath('data.id', $n1->id);

        $this->withToken($tokenA)
            ->getJson('/api/v1/notifications?unread_only=true')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $n2->id)
            ->assertJsonPath('meta.unread_count', 1);

        $this->withToken($tokenA)
            ->getJson('/api/v1/notifications?unread_only=false')
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $this->withToken($tokenA)
            ->getJson('/api/v1/notifications?unread_only=invalid')
            ->assertStatus(422);

        // Read-all clears remaining unread notifications for userA only
        $this->withToken($tokenA)
            ->postJson('/api/v1/notifications/read-all')
            ->assertOk()
            ->assertJsonPath('data.updated_count', 1)
            ->assertJsonPath('data.unread_count', 0);

        $this->assertDatabaseHas('in_app_notifications', ['id' => $n3->id, 'read_at' => null]);
    }

    public function test_cross_role_events_dispatch_notifications_and_respect_coi_and_self_exclude(): void
    {
        config()->set('services.ai.url', 'http://127.0.0.1:8001');
        config()->set('services.ai.token', 'test-internal-secret');

        $adminRoleId = Role::query()->where('slug', 'admin')->value('id');
        $evalRoleId = Role::query()->where('slug', 'evaluator')->value('id');

        $admin = User::factory()->admin()->create();
        $applicant = User::factory()->player()->create();
        $applicant->roles()->syncWithoutDetaching([$adminRoleId]); // Multi-role admin applicant

        // 1. Register studio notifies OTHER active admins, NOT self-admin applicant
        $applicantToken = $applicant->createToken('web')->plainTextToken;
        $profileRes = $this->withToken($applicantToken)
            ->postJson('/api/v1/developer/profile', [
                'studio_name' => 'Garuda Pixel Works',
                'country' => 'Indonesia',
                'website_url' => 'https://garudapixel.example.com',
                'contact_email' => 'studio@garudapixel.example.com',
                'contact_phone' => '+62811112222',
                'supporting_document_note' => 'SIUP / NIB terlampir.',
            ])
            ->assertCreated();

        $profileId = (int) $profileRes->json('data.id');
        $this->assertDatabaseHas('in_app_notifications', [
            'user_id' => $admin->id,
            'event_type' => 'developer_profile_registered',
            'action_url' => '/admin/developers',
        ]);
        $this->assertDatabaseMissing('in_app_notifications', [
            'user_id' => $applicant->id,
            'event_type' => 'developer_profile_registered',
        ]);

        // 2. Admin rejects then verifies -> notifies applicant
        app('auth')->forgetGuards();
        $adminToken = $admin->createToken('web')->plainTextToken;
        $this->withToken($adminToken)
            ->patchJson("/api/v1/admin/developers/{$profileId}/verification", [
                'verification_status' => 'rejected',
                'rejection_reason' => 'Tautan portofolio studio belum dapat diakses publik.',
            ])
            ->assertOk();

        $this->assertDatabaseHas('in_app_notifications', [
            'user_id' => $applicant->id,
            'event_type' => 'developer_profile_rejected',
            'action_url' => '/developer/register',
        ]);

        // Applicant resubmits -> admin notified again
        app('auth')->forgetGuards();
        $this->withToken($applicantToken)
            ->patchJson('/api/v1/developer/profile', [
                'supporting_document_note' => 'Tautan diperbarui ke repositori resmi.',
            ])
            ->assertOk();

        $this->assertSame(
            2,
            InAppNotification::query()
                ->where('user_id', $admin->id)
                ->where('event_type', 'developer_profile_registered')
                ->count(),
        );

        app('auth')->forgetGuards();
        $this->withToken($adminToken)
            ->patchJson("/api/v1/admin/developers/{$profileId}/verification", [
                'verification_status' => 'verified',
            ])
            ->assertOk();

        $this->assertDatabaseHas('in_app_notifications', [
            'user_id' => $applicant->id,
            'event_type' => 'developer_profile_verified',
        ]);

        // 3. AI Pre-Rating complete notifies Developer & independent Evaluator, excluding COI evaluator!
        $applicant->roles()->syncWithoutDetaching([$evalRoleId]); // Developer also holds evaluator role (COI!)
        $independentEvaluator = User::factory()->evaluator()->create();

        $game = Game::factory()->create(['developer_profile_id' => $profileId, 'title' => 'Nusantara Pulse']);
        $version = GameVersion::factory()->create(['game_id' => $game->id]);
        $submission = Submission::factory()->create([
            'game_version_id' => $version->id,
            'submitted_by' => $applicant->id,
            'status' => SubmissionStatus::Submitted,
            'submitted_at' => now(),
        ]);

        Http::fake([
            'http://127.0.0.1:8001/api/v1/analyze' => Http::response([
                'recommended_age_category' => '13+',
                'overall_confidence' => 0.89,
                'ai_provider' => 'heuristic',
                'ai_model_version' => 'igrs-heuristic-v1',
                'uncertainty_notes' => 'Normal',
                'findings' => [],
            ], 200),
        ]);

        app(AiPreRatingService::class)->processSubmission($submission->id, 'uuid-notif-1', 1);

        $this->assertDatabaseHas('in_app_notifications', [
            'user_id' => $applicant->id,
            'event_type' => 'ai_analysis_completed',
            'action_url' => "/developer/submissions/{$submission->id}",
        ]);
        $this->assertDatabaseHas('in_app_notifications', [
            'user_id' => $independentEvaluator->id,
            'event_type' => 'submission_ready_for_review',
            'action_url' => "/evaluator/reviews/{$submission->id}",
        ]);
        $this->assertDatabaseMissing('in_app_notifications', [
            'user_id' => $applicant->id,
            'event_type' => 'submission_ready_for_review',
        ]);

        // 4. Evaluator starts + requests revision -> notifies Developer
        app('auth')->forgetGuards();
        $evalToken = $independentEvaluator->createToken('web')->plainTextToken;
        $this->withToken($evalToken)
            ->postJson("/api/v1/evaluator/reviews/{$submission->id}/start")
            ->assertOk();

        $this->withToken($evalToken)
            ->postJson("/api/v1/evaluator/reviews/{$submission->id}/decision", [
                'decision' => 'revision_required',
                'decision_reason' => 'Lengkapi video gameplay minimal 30 detik sebelum diklasifikasi.',
            ])
            ->assertOk();

        $this->assertDatabaseHas('in_app_notifications', [
            'user_id' => $applicant->id,
            'event_type' => 'decision_revision_required',
            'action_url' => "/developer/submissions/{$submission->id}",
        ]);

        // 5. MinorPatch submit fast-tracks and notifies Evaluator (excluding COI)
        $cat13 = ClassificationCategory::query()->where('code', '13+')->firstOrFail();
        $dev2 = User::factory()->verifiedDeveloper()->create();
        $dev2->loadMissing('developerProfile');
        $g2 = Game::factory()->create([
            'developer_profile_id' => $dev2->developerProfile->id,
            'official_age_category_id' => $cat13->id,
            'title' => 'Taktik Jawa',
        ]);
        $g2->genres()->sync([Genre::query()->value('id')]);
        $g2->platforms()->sync([Platform::query()->value('id')]);
        GameVersion::factory()->create([
            'game_id' => $g2->id,
            'version_number' => '1.0.0',
            'is_published_version' => true,
        ]);
        $v2 = GameVersion::factory()->create([
            'game_id' => $g2->id,
            'version_number' => '1.0.1',
            'update_type' => VersionUpdateType::MinorPatch,
        ]);
        $patchSub = Submission::factory()->create([
            'game_version_id' => $v2->id,
            'submitted_by' => $dev2->id,
            'status' => SubmissionStatus::Draft,
        ]);
        Storage::disk('private')->put("submissions/{$patchSub->id}/c.png", 'c');
        Storage::disk('private')->put("submissions/{$patchSub->id}/s.png", 's');
        GameAsset::factory()->create(['submission_id' => $patchSub->id, 'uploaded_by' => $dev2->id, 'asset_type' => 'cover', 'storage_key' => "submissions/{$patchSub->id}/c.png"]);
        GameAsset::factory()->create(['submission_id' => $patchSub->id, 'uploaded_by' => $dev2->id, 'asset_type' => 'screenshot', 'storage_key' => "submissions/{$patchSub->id}/s.png"]);
        $decl = ContentDeclaration::create(['submission_id' => $patchSub->id, 'declared_by' => $dev2->id, 'confirmed_accurate' => true, 'declared_at' => now()]);
        foreach (ClassificationIndicator::query()->where('is_active', true)->pluck('id') as $indId) {
            DeclarationDetail::create(['content_declaration_id' => $decl->id, 'indicator_id' => $indId, 'is_present' => false, 'severity' => 'none']);
        }

        app('auth')->forgetGuards();
        $dev2Token = $dev2->createToken('web')->plainTextToken;

        // Updating a MinorPatch Draft must NOT notify Evaluators prior to submit()
        $notifCountBeforeDraftPatch = InAppNotification::query()
            ->where('user_id', $independentEvaluator->id)
            ->where('event_type', 'minor_patch_ready_for_review')
            ->count();

        $this->withToken($dev2Token)
            ->patchJson("/api/v1/developer/submissions/{$patchSub->id}", [
                'description' => 'Perbaikan crash pada layar awal.',
            ])
            ->assertOk();

        $this->assertSame(
            $notifCountBeforeDraftPatch,
            InAppNotification::query()
                ->where('user_id', $independentEvaluator->id)
                ->where('event_type', 'minor_patch_ready_for_review')
                ->count(),
        );

        $this->withToken($dev2Token)
            ->postJson("/api/v1/developer/submissions/{$patchSub->id}/submit")
            ->assertOk()
            ->assertJsonPath('data.status', 'waiting_for_review');

        $this->assertDatabaseHas('in_app_notifications', [
            'user_id' => $independentEvaluator->id,
            'event_type' => 'minor_patch_ready_for_review',
            'action_url' => "/evaluator/reviews/{$patchSub->id}",
        ]);
    }
}
