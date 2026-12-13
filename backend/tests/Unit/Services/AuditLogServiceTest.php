<?php

namespace Tests\Unit\Services;

use App\Enums\AuditActorType;
use App\Models\AuditLog;
use App\Models\Role;
use App\Models\User;
use App\Services\AuditLogService;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class AuditLogServiceTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RoleSeeder::class);
    }

    public function test_record_persists_human_actor_with_deterministic_sorted_multi_role_slugs(): void
    {
        $actor = User::factory()->create([
            'email' => 'multi-actor@example.com',
        ]);
        $target = User::factory()->player()->create();

        // Attach roles out of alphabetical order to verify deterministic sorting.
        $playerRole = Role::query()->where('slug', 'player')->firstOrFail();
        $evaluatorRole = Role::query()->where('slug', 'evaluator')->firstOrFail();
        $adminRole = Role::query()->where('slug', 'admin')->firstOrFail();
        $actor->roles()->sync([$playerRole->id, $adminRole->id, $evaluatorRole->id]);

        $service = app(AuditLogService::class);

        $log = DB::transaction(fn () => $service->record(
            action: 'admin.user_roles_updated',
            auditable: $target,
            actor: $actor,
            oldValues: ['roles' => ['player'], 'password' => 'should-be-redacted'],
            newValues: ['roles' => ['player', 'evaluator'], 'token' => 'secret-token'],
            metadata: [
                'ip_address' => '10.20.30.40',
                'user_agent' => 'IGRS-TestSuite/1.0',
            ],
        ));

        $this->assertInstanceOf(AuditLog::class, $log);
        $this->assertSame(AuditActorType::Human, $log->actor_type);
        $this->assertSame($actor->id, $log->actor_id);
        $this->assertSame('multi-actor@example.com', $log->actor_email);
        $this->assertSame('admin,evaluator,player', $log->actor_role);
        $this->assertSame(User::class, $log->auditable_type);
        $this->assertSame($target->id, $log->auditable_id);
        $this->assertSame('10.20.30.40', $log->ip_address);
        $this->assertSame('IGRS-TestSuite/1.0', $log->user_agent);
        $this->assertSame('[REDACTED]', $log->old_values['password']);
        $this->assertSame('[REDACTED]', $log->new_values['token']);
    }

    public function test_record_supports_system_actor_without_http_request_context(): void
    {
        $target = User::factory()->player()->create();

        $service = app(AuditLogService::class);

        $log = $service->record(
            action: 'system.account_maintenance',
            auditable: $target,
            actor: null,
            newValues: ['status' => 'checked'],
            metadata: [
                'ip_address' => null,
                'user_agent' => null,
            ],
        );

        $this->assertSame(AuditActorType::System, $log->actor_type);
        $this->assertNull($log->actor_id);
        $this->assertNull($log->actor_email);
        $this->assertNull($log->actor_role);
        $this->assertNull($log->ip_address);
        $this->assertNull($log->user_agent);
        $this->assertDatabaseHas('audit_logs', [
            'id' => $log->id,
            'action' => 'system.account_maintenance',
            'actor_type' => 'system',
        ]);
    }
}
