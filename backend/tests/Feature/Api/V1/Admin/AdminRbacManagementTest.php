<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Enums\AccountStatus;
use App\Models\User;
use App\Services\AdminUserRoleService;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class AdminRbacManagementTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RoleSeeder::class);
    }

    public function test_admin_endpoints_enforce_strict_rbac_and_active_verified_policy_matrix(): void
    {
        $target = User::factory()->player()->create();

        // Guest
        $this->getJson('/api/v1/admin/users')->assertUnauthorized();
        $this->patchJson("/api/v1/admin/users/{$target->id}/roles", ['role_slugs' => ['evaluator']])->assertUnauthorized();
        $this->patchJson("/api/v1/admin/users/{$target->id}/status", ['account_status' => 'suspended'])->assertUnauthorized();

        // Non-admin verified active roles
        $nonAdmins = [
            User::factory()->player()->create(),
            User::factory()->verifiedDeveloper()->create(),
            User::factory()->evaluator()->create(),
            User::factory()->admin()->unverified()->create(),
            User::factory()->admin()->suspended()->create(),
        ];

        foreach ($nonAdmins as $actor) {
            app('auth')->forgetGuards();
            $token = $actor->createToken('test')->plainTextToken;

            $this->withToken($token)->getJson('/api/v1/admin/users')->assertForbidden();
            $this->withToken($token)->patchJson("/api/v1/admin/users/{$target->id}/roles", ['role_slugs' => ['evaluator']])->assertForbidden();
            $this->withToken($token)->patchJson("/api/v1/admin/users/{$target->id}/status", ['account_status' => 'suspended'])->assertForbidden();
        }
    }

    public function test_admin_can_list_filter_and_paginate_users(): void
    {
        $admin = User::factory()->admin()->player()->create(['full_name' => 'Super Admin']);
        $evaluator = User::factory()->evaluator()->create(['full_name' => 'Budi Evaluator']);
        $suspendedPlayer = User::factory()->player()->suspended()->create(['full_name' => 'Siti Suspended']);

        $token = $admin->createToken('admin-web')->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/v1/admin/users?search=Budi&role=evaluator&per_page=10')
            ->assertOk()
            ->assertJsonStructure(['data', 'links', 'meta'])
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $evaluator->id);

        $this->withToken($token)
            ->getJson('/api/v1/admin/users?account_status=suspended')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $suspendedPlayer->id);
    }

    public function test_admin_can_assign_normalized_multi_roles_and_rejects_invalid_or_empty_roles(): void
    {
        $admin = User::factory()->admin()->create();
        $target = User::factory()->player()->create();
        $token = $admin->createToken('admin-web')->plainTextToken;

        // Invalid & empty validation
        $this->withToken($token)
            ->patchJson("/api/v1/admin/users/{$target->id}/roles", ['role_slugs' => []])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['role_slugs']);

        $this->withToken($token)
            ->patchJson("/api/v1/admin/users/{$target->id}/roles", ['role_slugs' => ['superhacker']])
            ->assertUnprocessable();

        // Duplicate, untrimmed, mixed-case slugs get normalized cleanly via prepareForValidation()
        $response = $this->withToken($token)
            ->patchJson("/api/v1/admin/users/{$target->id}/roles", [
                'role_slugs' => ['  Developer ', 'EVALUATOR', 'developer'],
            ]);

        $response->assertOk();
        $this->assertEqualsCanonicalizing(
            ['developer', 'evaluator'],
            $target->fresh()->roles()->pluck('slug')->all(),
        );
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $admin->id,
            'action' => 'admin.user_roles_updated',
            'auditable_id' => $target->id,
        ]);
    }

    public function test_self_demotion_self_suspend_and_last_active_verified_admin_lock_are_enforced(): void
    {
        $adminA = User::factory()->admin()->create();
        $adminB = User::factory()->admin()->create();

        // Distractor admins who must NOT count toward "active verified admin" availability:
        $unverifiedAdmin = User::factory()->admin()->unverified()->create();
        $suspendedAdmin = User::factory()->admin()->suspended()->create();
        $deletedAdmin = User::factory()->admin()->create();
        $deletedAdmin->delete();

        $tokenA = $adminA->createToken('admin-a')->plainTextToken;

        // 1. Self-demotion & self-suspend blocked even when Admin B exists
        $this->withToken($tokenA)
            ->patchJson("/api/v1/admin/users/{$adminA->id}/roles", ['role_slugs' => ['player']])
            ->assertUnprocessable();

        $this->withToken($tokenA)
            ->patchJson("/api/v1/admin/users/{$adminA->id}/status", [
                'account_status' => 'suspended',
                'reason' => 'Self lock attempt',
            ])
            ->assertUnprocessable();

        // 2. Admin A CAN demote Admin B while Admin A remains active verified
        $this->withToken($tokenA)
            ->patchJson("/api/v1/admin/users/{$adminB->id}/roles", ['role_slugs' => ['evaluator']])
            ->assertOk();

        // 3. Now Admin A is the ONLY active verified non-deleted admin (unverified/suspended/deleted do not count).
        // Stale-demoted Admin B cannot invoke AdminUserRoleService (blocked 403 inside transaction).
        $service = app(AdminUserRoleService::class);

        try {
            $service->updateRoles($adminB, $adminA, ['player']);
            $this->fail('Expected HttpResponseException for stale demoted actor.');
        } catch (HttpResponseException $e) {
            $this->assertSame(403, $e->getResponse()->getStatusCode());
        }

        try {
            $service->updateStatus($adminB, $adminA, AccountStatus::Suspended, 'Attempted lock');
            $this->fail('Expected HttpResponseException for stale demoted actor.');
        } catch (HttpResponseException $e) {
            $this->assertSame(403, $e->getResponse()->getStatusCode());
        }

        // Remaining active verified Admin A also cannot demote or suspend themselves.
        try {
            $service->updateRoles($adminA, $adminA, ['player']);
            $this->fail('Expected ValidationException for last-admin / self role demotion.');
        } catch (ValidationException $e) {
            $this->assertArrayHasKey('role_slugs', $e->errors());
        }

        try {
            $service->updateStatus($adminA, $adminA, AccountStatus::Suspended, 'Attempted self lock');
            $this->fail('Expected ValidationException for last-admin / self suspension.');
        } catch (ValidationException $e) {
            $this->assertArrayHasKey('account_status', $e->errors());
        }

        $this->assertTrue($adminA->fresh()->hasRole('admin'));
        $this->assertSame(AccountStatus::Active, $adminA->fresh()->account_status);
        $this->assertNotNull($unverifiedAdmin->id);
        $this->assertNotNull($suspendedAdmin->id);
    }

    public function test_suspending_user_immediately_revokes_all_sanctum_tokens_and_records_audit_log(): void
    {
        $admin = User::factory()->admin()->create();
        $target = User::factory()->player()->create();

        $targetToken1 = $target->createToken('phone')->plainTextToken;
        $targetToken2 = $target->createToken('desktop')->plainTextToken;

        $adminToken = $admin->createToken('admin-web')->plainTextToken;

        $this->withToken($adminToken)
            ->patchJson("/api/v1/admin/users/{$target->id}/status", [
                'account_status' => 'suspended',
                'reason' => 'Pelanggaran aturan komunitas',
            ])
            ->assertOk()
            ->assertJsonPath('data.account_status', 'suspended');

        $this->assertSame(AccountStatus::Suspended, $target->fresh()->account_status);
        $this->assertDatabaseMissing('personal_access_tokens', [
            'tokenable_type' => User::class,
            'tokenable_id' => $target->id,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $admin->id,
            'action' => 'admin.user_status_updated',
            'auditable_id' => $target->id,
        ]);

        app('auth')->forgetGuards();
        $this->withToken($targetToken1)->getJson('/api/v1/auth/me')->assertUnauthorized();
        $this->withToken($targetToken2)->getJson('/api/v1/auth/me')->assertUnauthorized();

        // Reactivate user
        $this->withToken($adminToken)
            ->patchJson("/api/v1/admin/users/{$target->id}/status", [
                'account_status' => 'active',
                'reason' => 'Banding disetujui',
            ])
            ->assertOk()
            ->assertJsonPath('data.account_status', 'active');
    }

    public function test_admin_search_escapes_like_wildcards_and_service_guards_invalid_role_arrays(): void
    {
        $admin = User::factory()->admin()->create();
        $underscored = User::factory()->player()->create([
            'username' => 'john_dev',
            'full_name' => 'John Underscore',
        ]);
        User::factory()->player()->create([
            'username' => 'johnXdev',
            'full_name' => 'John Wildcard',
        ]);

        $token = $admin->createToken('admin-web')->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/v1/admin/users?search=john_dev')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $underscored->id);

        $service = app(AdminUserRoleService::class);

        try {
            $service->updateRoles($admin, $underscored, []);
            $this->fail('Expected ValidationException for empty role slugs.');
        } catch (ValidationException $e) {
            $this->assertArrayHasKey('role_slugs', $e->errors());
        }

        try {
            $service->updateRoles($admin, $underscored, ['unknown_role']);
            $this->fail('Expected ValidationException for unknown role slug.');
        } catch (ValidationException $e) {
            $this->assertArrayHasKey('role_slugs', $e->errors());
        }

        $this->assertSame(['player'], $underscored->fresh()->roles()->pluck('slug')->all());
    }
}
