<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Enums\DeveloperVerificationStatus;
use App\Enums\GameReleaseStatus;
use App\Enums\SubmissionStatus;
use App\Models\AuditLog;
use App\Models\ClassificationCategory;
use App\Models\ClassificationIndicator;
use App\Models\DeveloperProfile;
use App\Models\Game;
use App\Models\GameVersion;
use App\Models\Submission;
use App\Models\User;
use App\Services\InAppNotificationService;
use Database\Seeders\MasterClassificationSeeder;
use Database\Seeders\MasterTaxonomySeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminGovernanceAndAuditTest extends TestCase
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

    public function test_non_admin_actors_are_blocked_across_all_governance_and_settings_endpoints(): void
    {
        $this->getJson('/api/v1/admin/dashboard')->assertUnauthorized();
        $this->getJson('/api/v1/admin/settings')->assertUnauthorized();
        $this->getJson('/api/v1/admin/audit-logs')->assertUnauthorized();

        $player = User::factory()->player()->create();
        $evaluator = User::factory()->evaluator()->create();
        $categoryId = ClassificationCategory::query()->value('id');
        $indicatorId = ClassificationIndicator::query()->value('id');

        foreach ([$player, $evaluator] as $actor) {
            app('auth')->forgetGuards();
            $token = $actor->createToken('web')->plainTextToken;

            $this->withToken($token)->getJson('/api/v1/admin/dashboard')->assertForbidden();
            $this->withToken($token)->getJson('/api/v1/admin/settings')->assertForbidden();
            $this->withToken($token)
                ->patchJson("/api/v1/admin/settings/categories/{$categoryId}", [
                    'name' => 'Test Cat',
                    'description' => 'Updated category description.',
                ])
                ->assertForbidden();
            $this->withToken($token)
                ->postJson('/api/v1/admin/settings/indicators', [
                    'code' => 'custom_test',
                    'name' => 'Custom Indicator',
                    'description' => 'Custom indicator description text.',
                    'default_min_age_category_id' => $categoryId,
                ])
                ->assertForbidden();
            $this->withToken($token)
                ->patchJson("/api/v1/admin/settings/indicators/{$indicatorId}", [
                    'is_active' => false,
                ])
                ->assertForbidden();
            $this->withToken($token)->getJson('/api/v1/admin/audit-logs')->assertForbidden();
            $this->withToken($token)->deleteJson("/api/v1/admin/users/{$player->id}")->assertForbidden();
        }
    }

    public function test_admin_dashboard_returns_aggregated_governance_counts_and_recent_audit_logs(): void
    {
        $admin = User::factory()->admin()->create();
        $suspended = User::factory()->suspended()->create();
        $archived = User::factory()->player()->create();
        $archived->delete();

        $pendingDevUser = User::factory()->player()->create();
        DeveloperProfile::factory()->create([
            'user_id' => $pendingDevUser->id,
            'verification_status' => DeveloperVerificationStatus::Pending,
        ]);

        $verifiedDev = User::factory()->verifiedDeveloper()->create();
        $verifiedDev->loadMissing('developerProfile');
        $cat13 = ClassificationCategory::query()->where('code', '13+')->firstOrFail();

        $game = Game::factory()->create([
            'developer_profile_id' => $verifiedDev->developerProfile->id,
            'official_age_category_id' => $cat13->id,
            'release_status' => GameReleaseStatus::Released,
        ]);
        $version = GameVersion::factory()->create(['game_id' => $game->id]);
        Submission::factory()->create([
            'game_version_id' => $version->id,
            'submitted_by' => $verifiedDev->id,
            'status' => SubmissionStatus::WaitingForReview,
        ]);

        app(InAppNotificationService::class)->notifyUser($admin->id, 'developer_profile_registered', 'Studio Baru', 'Menunggu verifikasi.');

        $audit = new AuditLog;
        $audit->forceFill([
            'actor_id' => $archived->id,
            'actor_type' => 'human',
            'actor_email' => $archived->email,
            'actor_role' => 'player',
            'action' => 'auth.login',
            'auditable_type' => $archived->getMorphClass(),
            'auditable_id' => $archived->id,
            'old_values' => ['api_secret' => 'plain-secret'],
            'new_values' => ['status' => 'ok'],
        ])->save();

        $token = $admin->createToken('web')->plainTextToken;
        $res = $this->withToken($token)
            ->getJson('/api/v1/admin/dashboard')
            ->assertOk()
            ->assertJsonPath('data.user_counts.suspended', 1)
            ->assertJsonPath('data.user_counts.archived', 1)
            ->assertJsonPath('data.developer_counts.pending', 1)
            ->assertJsonPath('data.developer_counts.verified', 1)
            ->assertJsonPath('data.submission_counts.total_games', 1)
            ->assertJsonPath('data.submission_counts.released_games', 1)
            ->assertJsonPath('data.submission_counts.in_review', 1)
            ->assertJsonPath('data.settings_counts.categories_count', 6)
            ->assertJsonPath('data.unread_notifications_count', 1);

        $this->assertStringNotContainsString('plain-secret', $res->getContent());
    }

    public function test_admin_settings_enforces_rule_02_category_lock_and_last_indicator_protection(): void
    {
        $admin = User::factory()->admin()->create();
        $token = $admin->createToken('web')->plainTextToken;
        $cat13 = ClassificationCategory::query()->where('code', '13+')->firstOrFail();

        $this->withToken($token)
            ->getJson('/api/v1/admin/settings')
            ->assertOk()
            ->assertJsonCount(6, 'data.categories');

        // RULE-02 lock rejects code / min_age / sort_order / is_active mutation
        $this->withToken($token)
            ->patchJson("/api/v1/admin/settings/categories/{$cat13->id}", [
                'code' => '14+',
                'name' => 'Usia 14+',
                'description' => 'Attempted illegal category code mutation.',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['code']);

        $this->withToken($token)
            ->patchJson("/api/v1/admin/settings/categories/{$cat13->id}", [
                'name' => 'Remaja 13+ (IGRS)',
                'description' => 'Sesuai untuk usia 13 tahun ke atas dengan pengawasan wajar.',
            ])
            ->assertOk()
            ->assertJsonPath('data.name', 'Remaja 13+ (IGRS)');

        // Create new indicator with uppercase/whitespace normalization + sort_order max enforcement
        $this->withToken($token)
            ->postJson('/api/v1/admin/settings/indicators', [
                'code' => '  LOOT_BOX  ',
                'name' => '  Mekanik Gacha / Loot Box  ',
                'description' => 'Pembelian acak berbayar yang menyerupai mekanik peluang.',
                'default_min_age_category_id' => $cat13->id,
                'sort_order' => 70000,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['sort_order']);

        $created = $this->withToken($token)
            ->postJson('/api/v1/admin/settings/indicators', [
                'code' => '  LOOT_BOX  ',
                'name' => '  Mekanik Gacha / Loot Box  ',
                'description' => 'Pembelian acak berbayar yang menyerupai mekanik peluang.',
                'default_min_age_category_id' => $cat13->id,
            ])
            ->assertCreated()
            ->assertJsonPath('data.code', 'loot_box')
            ->assertJsonPath('data.is_active', true);

        $indicatorId = (int) $created->json('data.id');

        // Deactivate all indicators except one, then verify last active indicator is protected
        $allIds = ClassificationIndicator::query()->orderBy('id')->pluck('id')->all();
        $lastId = array_pop($allIds);
        foreach ($allIds as $id) {
            $this->withToken($token)
                ->patchJson("/api/v1/admin/settings/indicators/{$id}", ['is_active' => false])
                ->assertOk();
        }

        $this->withToken($token)
            ->patchJson("/api/v1/admin/settings/indicators/{$lastId}", ['is_active' => false])
            ->assertStatus(409)
            ->assertJsonPath('code', 'CANNOT_DEACTIVATE_LAST_INDICATOR');

        // Update name of created indicator (and code cannot be changed)
        $this->withToken($token)
            ->patchJson("/api/v1/admin/settings/indicators/{$indicatorId}", [
                'is_active' => true,
                'name' => 'Mekanik Gacha Berbayar',
            ])
            ->assertOk()
            ->assertJsonPath('data.name', 'Mekanik Gacha Berbayar');

        $this->assertDatabaseHas('audit_logs', ['action' => 'admin.category_updated']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'admin.indicator_created']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'admin.indicator_updated']);
    }

    public function test_admin_audit_logs_supports_filters_trashed_actor_and_redaction(): void
    {
        $admin = User::factory()->admin()->create();
        $archivedActor = User::factory()->player()->create(['full_name' => 'Arsip Actor']);
        $archivedActor->delete();

        $log = new AuditLog;
        $log->forceFill([
            'actor_id' => $archivedActor->id,
            'actor_type' => 'human',
            'actor_email' => 'arsip@example.com',
            'actor_role' => 'player',
            'action' => 'admin.special_%_event',
            'auditable_type' => $archivedActor->getMorphClass(),
            'auditable_id' => $archivedActor->id,
            'old_values' => ['password_hash' => 'leaked-secret'],
            'new_values' => ['note' => 'normal-note'],
        ])->save();

        $token = $admin->createToken('web')->plainTextToken;

        // Invalid date range -> 422
        $this->withToken($token)
            ->getJson('/api/v1/admin/audit-logs?date_from=2026-12-15&date_to=2026-12-10')
            ->assertStatus(422);

        $today = now()->toDateString();
        $res = $this->withToken($token)
            ->getJson("/api/v1/admin/audit-logs?search=%25_event&actor_type=human&date_from={$today}&date_to={$today}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.actor.full_name', 'Arsip Actor')
            ->assertJsonPath('data.0.old_values.password_hash', '[REDACTED]');

        $this->assertStringNotContainsString('leaked-secret', $res->getContent());
    }

    public function test_admin_user_soft_delete_and_restore_enforce_last_admin_lock_and_audit(): void
    {
        $admin = User::factory()->admin()->create();
        $player = User::factory()->player()->create();
        $playerToken = $player->createToken('web')->plainTextToken;
        $adminToken = $admin->createToken('web')->plainTextToken;

        // Self-archive blocked (last active verified admin)
        $this->withToken($adminToken)
            ->deleteJson("/api/v1/admin/users/{$admin->id}")
            ->assertStatus(422);

        // Soft delete player -> token revoked + deleted_at populated
        $this->withToken($adminToken)
            ->deleteJson("/api/v1/admin/users/{$player->id}")
            ->assertOk()
            ->assertJsonPath('data.id', $player->id);

        $this->assertSoftDeleted('users', ['id' => $player->id]);
        $this->assertDatabaseCount('personal_access_tokens', 1); // Only admin token remains

        // Revoked / trashed user cannot hit protected API
        app('auth')->forgetGuards();
        $this->withToken($playerToken)->getJson('/api/v1/auth/me')->assertUnauthorized();

        // include_trashed=true surfaces soft-deleted user
        app('auth')->forgetGuards();
        $this->withToken($adminToken)
            ->getJson('/api/v1/admin/users?include_trashed=true')
            ->assertOk()
            ->assertJsonFragment(['id' => $player->id]);

        // Restore active user -> 409 USER_NOT_ARCHIVED
        $this->withToken($adminToken)
            ->postJson("/api/v1/admin/users/{$admin->id}/restore")
            ->assertStatus(409)
            ->assertJsonPath('code', 'USER_NOT_ARCHIVED');

        // Restore archived player -> deleted_at cleared + audit recorded
        $this->withToken($adminToken)
            ->postJson("/api/v1/admin/users/{$player->id}/restore")
            ->assertOk()
            ->assertJsonPath('data.deleted_at', null);

        $this->assertNotSoftDeleted('users', ['id' => $player->id]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'admin.user_archived']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'admin.user_restored']);
    }
}
