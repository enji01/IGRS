<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Enums\DeveloperVerificationStatus;
use App\Models\DeveloperProfile;
use App\Models\User;
use App\Services\DeveloperVerificationService;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class AdminDeveloperVerificationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RoleSeeder::class);
    }

    public function test_admin_developer_endpoints_enforce_strict_rbac_and_numeric_route_constraints(): void
    {
        $profile = DeveloperProfile::factory()->create();

        $this->getJson('/api/v1/admin/developers')->assertUnauthorized();
        $this->patchJson("/api/v1/admin/developers/{$profile->id}/verification", [
            'verification_status' => 'verified',
        ])->assertUnauthorized();

        $nonAdmins = [
            User::factory()->player()->create(),
            User::factory()->verifiedDeveloper()->create(),
            User::factory()->evaluator()->create(),
            User::factory()->admin()->unverified()->create(),
            User::factory()->admin()->suspended()->create(),
        ];

        foreach ($nonAdmins as $actor) {
            app('auth')->forgetGuards();
            $token = $actor->createToken('web')->plainTextToken;

            $this->withToken($token)->getJson('/api/v1/admin/developers')->assertForbidden();
            $this->withToken($token)->patchJson("/api/v1/admin/developers/{$profile->id}/verification", [
                'verification_status' => 'verified',
            ])->assertForbidden();
        }

        $admin = User::factory()->admin()->create();
        app('auth')->forgetGuards();
        $adminToken = $admin->createToken('web')->plainTextToken;

        $this->withToken($adminToken)
            ->patchJson('/api/v1/admin/developers/not-a-number/verification', [
                'verification_status' => 'verified',
            ])->assertNotFound();
    }

    public function test_admin_can_list_filter_escape_wildcards_and_paginate_developers_without_n_plus_one(): void
    {
        $admin = User::factory()->admin()->create(['full_name' => 'Admin Reviewer']);
        $softDeletedReviewer = User::factory()->admin()->create(['full_name' => 'Former Admin']);
        $softDeletedReviewer->delete();

        $pendingFirst = DeveloperProfile::factory()->create([
            'studio_name' => 'Alpha Studio',
            'verification_status' => DeveloperVerificationStatus::Pending,
            'created_at' => now()->subHours(2),
        ]);
        $pendingWildcard = DeveloperProfile::factory()->create([
            'studio_name' => '100%_Indie Studio',
            'verification_status' => DeveloperVerificationStatus::Pending,
            'created_at' => now()->subHour(),
        ]);
        $verifiedOther = DeveloperProfile::factory()->verified()->create([
            'studio_name' => '100% Verified Studio',
            'verified_by' => $softDeletedReviewer->id,
        ]);

        // Soft-deleted owner must not crash resource serialization when included in listing
        $deletedOwner = User::factory()->player()->create(['full_name' => 'Deleted Owner']);
        DeveloperProfile::factory()->create([
            'user_id' => $deletedOwner->id,
            'studio_name' => 'Orphaned Studio',
            'verification_status' => DeveloperVerificationStatus::Pending,
        ]);
        $deletedOwner->delete();

        $token = $admin->createToken('admin-web')->plainTextToken;

        // Default status=pending in FIFO order + bounded queries
        DB::flushQueryLog();
        DB::enableQueryLog();

        $defaultList = $this->withToken($token)->getJson('/api/v1/admin/developers');

        $queryCount = count(DB::getQueryLog());
        DB::disableQueryLog();

        $defaultList->assertOk()
            ->assertJsonStructure(['data', 'links', 'meta'])
            ->assertJsonCount(3, 'data')
            ->assertJsonPath('data.0.id', $pendingFirst->id)
            ->assertJsonPath('data.1.id', $pendingWildcard->id);
        $this->assertLessThanOrEqual(8, $queryCount);

        // SQL LIKE wildcard search must be scoped within verification_status filter (not leak verifiedOther)
        $this->withToken($token)
            ->getJson('/api/v1/admin/developers?verification_status=pending&search='.urlencode('100%_Indie'))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $pendingWildcard->id);

        // Listing verified rows safely handles soft-deleted verifier (null verifier instead of 500) + case-insensitive status query
        $this->withToken($token)
            ->getJson('/api/v1/admin/developers?verification_status=VERIFIED')
            ->assertOk()
            ->assertJsonPath('data.0.id', $verifiedOther->id)
            ->assertJsonPath('data.0.verifier', null);

        // Invalid filter query rejected cleanly
        $this->withToken($token)
            ->getJson('/api/v1/admin/developers?verification_status=invalid_state&per_page=999')
            ->assertUnprocessable();
    }

    public function test_admin_can_approve_developer_atomically_granting_role_non_destructively_with_audit_log(): void
    {
        $admin = User::factory()->admin()->create();
        $applicant = User::factory()->player()->evaluator()->create();
        $profile = DeveloperProfile::factory()->create([
            'user_id' => $applicant->id,
            'verification_status' => DeveloperVerificationStatus::Pending,
        ]);

        $token = $admin->createToken('admin-web')->plainTextToken;

        $response = $this->withToken($token)->patchJson("/api/v1/admin/developers/{$profile->id}/verification", [
            'verification_status' => '  VERIFIED ',
            'rejection_reason' => 'ok',
        ]);

        $response->assertOk()
            ->assertJsonPath('data.verification_status', 'verified')
            ->assertJsonPath('data.verified_by', $admin->id)
            ->assertJsonPath('data.verifier.id', $admin->id)
            ->assertJsonPath('data.rejection_reason', null);

        $profile->refresh();
        $this->assertSame(DeveloperVerificationStatus::Verified, $profile->verification_status);
        $this->assertSame($admin->id, $profile->verified_by);
        $this->assertNotNull($profile->verified_at);
        $this->assertNull($profile->rejection_reason);

        // Must preserve existing player & evaluator roles while adding developer
        $this->assertEqualsCanonicalizing(
            ['player', 'evaluator', 'developer'],
            $applicant->fresh()->roles()->pluck('slug')->all(),
        );

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $admin->id,
            'action' => 'admin.developer_verified',
            'auditable_id' => $profile->id,
        ]);
    }

    public function test_admin_can_reject_developer_with_mandatory_reason_without_granting_developer_role(): void
    {
        $admin = User::factory()->admin()->create();
        $player = User::factory()->player()->create();
        $profile = DeveloperProfile::factory()->create([
            'user_id' => $player->id,
            'verification_status' => DeveloperVerificationStatus::Pending,
        ]);

        $token = $admin->createToken('admin-web')->plainTextToken;

        // Whitespace-only or too-short reason fails 422
        $this->withToken($token)->patchJson("/api/v1/admin/developers/{$profile->id}/verification", [
            'verification_status' => 'rejected',
            'rejection_reason' => '          ',
        ])->assertUnprocessable()->assertJsonValidationErrors(['rejection_reason']);

        $this->withToken($token)->patchJson("/api/v1/admin/developers/{$profile->id}/verification", [
            'verification_status' => 'rejected',
            'rejection_reason' => 'Kurang',
        ])->assertUnprocessable()->assertJsonValidationErrors(['rejection_reason']);

        $reason = 'Dokumen legalitas studio belum lengkap dan tautan situs tidak aktif.';

        $response = $this->withToken($token)->patchJson("/api/v1/admin/developers/{$profile->id}/verification", [
            'verification_status' => 'rejected',
            'rejection_reason' => "  {$reason}  ",
        ]);

        $response->assertOk()
            ->assertJsonPath('data.verification_status', 'rejected')
            ->assertJsonPath('data.verified_by', $admin->id)
            ->assertJsonPath('data.verified_at', null)
            ->assertJsonPath('data.rejection_reason', $reason);

        $this->assertSame(['player'], $player->fresh()->roles()->pluck('slug')->all());
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $admin->id,
            'action' => 'admin.developer_rejected',
            'auditable_id' => $profile->id,
        ]);
    }

    public function test_verification_blocks_self_verification_non_pending_transitions_suspended_or_deleted_targets_and_stale_admin(): void
    {
        $admin = User::factory()->admin()->create();
        $adminToken = $admin->createToken('admin-web')->plainTextToken;

        // Self-verification blocked 403
        $ownProfile = DeveloperProfile::factory()->create([
            'user_id' => $admin->id,
            'verification_status' => DeveloperVerificationStatus::Pending,
        ]);

        $this->withToken($adminToken)->patchJson("/api/v1/admin/developers/{$ownProfile->id}/verification", [
            'verification_status' => 'verified',
        ])->assertForbidden()->assertJsonPath('code', 'SELF_VERIFICATION_FORBIDDEN');

        // Cannot set status back to 'pending'
        $pendingProfile = DeveloperProfile::factory()->create([
            'verification_status' => DeveloperVerificationStatus::Pending,
        ]);
        $this->withToken($adminToken)->patchJson("/api/v1/admin/developers/{$pendingProfile->id}/verification", [
            'verification_status' => 'pending',
        ])->assertUnprocessable()->assertJsonValidationErrors(['verification_status']);

        // Cannot verify already-verified profile (409)
        $alreadyVerified = DeveloperProfile::factory()->verified()->create();
        $this->withToken($adminToken)->patchJson("/api/v1/admin/developers/{$alreadyVerified->id}/verification", [
            'verification_status' => 'rejected',
            'rejection_reason' => 'Terlambat ditolak oleh admin kedua.',
        ])->assertConflict()->assertJsonPath('code', 'INVALID_VERIFICATION_TRANSITION');

        // Cannot approve suspended user (409)
        $suspendedUser = User::factory()->player()->suspended()->create();
        $suspendedProfile = DeveloperProfile::factory()->create([
            'user_id' => $suspendedUser->id,
            'verification_status' => DeveloperVerificationStatus::Pending,
        ]);
        $this->withToken($adminToken)->patchJson("/api/v1/admin/developers/{$suspendedProfile->id}/verification", [
            'verification_status' => 'verified',
        ])->assertConflict()->assertJsonPath('code', 'TARGET_USER_SUSPENDED');

        // Cannot verify soft-deleted user (409, zero null-dereference 500)
        $deletedUser = User::factory()->player()->create();
        $deletedUserProfile = DeveloperProfile::factory()->create([
            'user_id' => $deletedUser->id,
            'verification_status' => DeveloperVerificationStatus::Pending,
        ]);
        $deletedUser->delete();

        $this->withToken($adminToken)->patchJson("/api/v1/admin/developers/{$deletedUserProfile->id}/verification", [
            'verification_status' => 'verified',
        ])->assertConflict()->assertJsonPath('code', 'TARGET_USER_NOT_FOUND');

        // Stale admin actor re-check inside service transaction
        $demotedAdmin = User::factory()->admin()->create();
        $demotedAdmin->roles()->detach();

        try {
            app(DeveloperVerificationService::class)->verifyProfile(
                actor: $demotedAdmin,
                profile: $pendingProfile,
                targetStatus: DeveloperVerificationStatus::Verified,
            );
            $this->fail('Expected FORBIDDEN_ROLE HttpResponseException was not thrown.');
        } catch (HttpResponseException $exception) {
            $response = $exception->getResponse();
            $this->assertSame(403, $response->getStatusCode());
            $decoded = json_decode((string) $response->getContent(), true);
            $this->assertSame('FORBIDDEN_ROLE', $decoded['code'] ?? null);
            $this->assertSame(
                DeveloperVerificationStatus::Pending,
                $pendingProfile->fresh()->verification_status,
            );
        }
    }
}
