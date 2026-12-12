<?php

namespace Tests\Unit\Models;

use App\Enums\AuditActorType;
use App\Models\AuditLog;
use App\Models\Submission;
use App\Models\User;
use Illuminate\Database\Eloquent\MassAssignmentException;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use LogicException;
use Tests\TestCase;

class AuditLogImmutabilityTest extends TestCase
{
    use RefreshDatabase;

    public function test_audit_log_supports_human_and_system_actors_without_updated_or_deleted_at(): void
    {
        $this->assertFalse(Schema::hasColumn('audit_logs', 'updated_at'));
        $this->assertFalse(Schema::hasColumn('audit_logs', 'deleted_at'));

        $admin = User::factory()->admin()->create();

        $humanLog = AuditLog::create([
            'actor_id' => $admin->id,
            'actor_type' => AuditActorType::Human,
            'actor_email' => $admin->email,
            'actor_role' => 'admin',
            'action' => 'developer.verified',
            'auditable_type' => User::class,
            'auditable_id' => $admin->id,
            'new_values' => ['verification_status' => 'verified'],
            'ip_address' => '127.0.0.1',
            'user_agent' => 'PHPUnit',
        ]);

        $systemLog = AuditLog::create([
            'actor_id' => null,
            'actor_type' => AuditActorType::System,
            'actor_email' => null,
            'actor_role' => null,
            'action' => 'ai.job.fallback_unavailable',
            'auditable_type' => User::class,
            'auditable_id' => $admin->id,
            'old_values' => null,
            'new_values' => ['status' => 'ai_unavailable'],
            'ip_address' => null,
            'user_agent' => null,
        ]);

        $this->assertDatabaseHas('audit_logs', ['id' => $humanLog->id, 'actor_type' => 'human']);
        $this->assertDatabaseHas('audit_logs', ['id' => $systemLog->id, 'actor_type' => 'system']);
    }

    public function test_audit_log_blocks_eloquent_update_and_delete(): void
    {
        $log = AuditLog::create([
            'actor_type' => AuditActorType::System,
            'action' => 'system.boot',
            'auditable_type' => User::class,
            'auditable_id' => 1,
        ]);

        try {
            $log->update(['action' => 'tampered']);
            $this->fail('Expected LogicException when updating AuditLog model.');
        } catch (LogicException) {
            $this->assertDatabaseHas('audit_logs', ['id' => $log->id, 'action' => 'system.boot']);
        }

        $this->expectException(LogicException::class);
        $log->delete();
    }

    public function test_audit_log_blocks_query_builder_update_and_delete_via_mysql_trigger(): void
    {
        $log = AuditLog::create([
            'actor_type' => AuditActorType::System,
            'action' => 'system.immutable_check',
            'auditable_type' => User::class,
            'auditable_id' => 1,
        ]);

        try {
            DB::table('audit_logs')->where('id', $log->id)->update(['action' => 'tampered']);
            $this->fail('Expected MySQL BEFORE UPDATE trigger to reject mutation.');
        } catch (QueryException) {
            $this->assertDatabaseHas('audit_logs', ['id' => $log->id, 'action' => 'system.immutable_check']);
        }

        $this->expectException(QueryException::class);
        DB::table('audit_logs')->where('id', $log->id)->delete();
    }

    public function test_audit_log_persists_redacted_sensitive_fields_and_blocks_mass_assigned_created_at(): void
    {
        $spoofedPast = '2000-01-01 00:00:00';

        $log = AuditLog::create([
            'actor_type' => AuditActorType::System,
            'action' => 'user.credentials_updated',
            'auditable_type' => User::class,
            'auditable_id' => 1,
            'created_at' => $spoofedPast,
            'old_values' => [
                'email' => 'dev@igrs.test',
                'current_password' => 'OldPass123!',
            ],
            'new_values' => [
                'email' => 'dev@igrs.test',
                'password_confirmation' => 'NewPass123!',
                'access_token' => 'bearer-abc',
                'nested' => (object) [
                    'client_secret' => 'sec-999',
                    'api_key' => 'key-999',
                    'note' => 'safe-note',
                ],
            ],
        ]);

        $fresh = AuditLog::query()->findOrFail($log->id);

        $this->assertNotSame($spoofedPast, $fresh->created_at?->format('Y-m-d H:i:s'));
        $this->assertSame('dev@igrs.test', $fresh->old_values['email']);
        $this->assertSame('[REDACTED]', $fresh->old_values['current_password']);
        $this->assertSame('[REDACTED]', $fresh->new_values['password_confirmation']);
        $this->assertSame('[REDACTED]', $fresh->new_values['access_token']);
        $this->assertSame('[REDACTED]', $fresh->new_values['nested']['client_secret']);
        $this->assertSame('[REDACTED]', $fresh->new_values['nested']['api_key']);
        $this->assertSame('safe-note', $fresh->new_values['nested']['note']);
    }

    public function test_sensitive_privilege_fields_are_protected_from_mass_assignment(): void
    {
        $user = new User([
            'full_name' => 'Raka',
            'username' => 'raka_safe',
            'email' => 'raka@safe.test',
            'password' => 'secret',
            'account_status' => 'suspended',
        ]);
        $this->assertNull($user->getAttribute('account_status'));

        $this->expectException(MassAssignmentException::class);
        new Submission([
            'status' => 'approved',
            'submitted_by' => 999,
        ]);
    }
}
