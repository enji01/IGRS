<?php

namespace Tests\Feature\Api\V1\Profile;

use App\Enums\AccountStatus;
use App\Models\AuditLog;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ProfileManagementTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RoleSeeder::class);
    }

    public function test_active_verified_user_can_update_profile_while_username_email_and_privileges_remain_immutable(): void
    {
        $user = User::factory()->player()->create([
            'full_name' => 'Nama Lama',
            'username' => 'immutable_user',
            'email' => 'immutable@example.com',
            'profile_picture' => null,
        ]);

        $token = $user->createToken('web')->plainTextToken;

        $response = $this->withToken($token)->patchJson('/api/v1/profile', [
            'full_name' => 'Nama Baru Keren',
            'profile_picture' => 'https://cdn.example.com/avatars/u1.png',
            // Read-only / privileged fields that must be ignored or rejected cleanly:
            'username' => 'hacked_username',
            'email' => 'hacked@example.com',
            'account_status' => 'suspended',
            'role_slugs' => ['admin'],
        ]);

        $response->assertOk()
            ->assertJsonPath('data.full_name', 'Nama Baru Keren')
            ->assertJsonPath('data.username', 'immutable_user')
            ->assertJsonPath('data.email', 'immutable@example.com')
            ->assertJsonPath('data.profile_picture', 'https://cdn.example.com/avatars/u1.png');

        $user->refresh();
        $this->assertSame('Nama Baru Keren', $user->full_name);
        $this->assertSame('immutable_user', $user->username);
        $this->assertSame('immutable@example.com', $user->email);
        $this->assertSame(AccountStatus::Active, $user->account_status);
        $this->assertSame(['player'], $user->roles()->pluck('slug')->all());

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $user->id,
            'action' => 'profile.updated',
            'auditable_id' => $user->id,
        ]);
    }

    public function test_profile_picture_rejects_unsafe_url_schemes_and_accepts_null(): void
    {
        $user = User::factory()->player()->create([
            'profile_picture' => 'https://cdn.example.com/old.png',
        ]);
        $token = $user->createToken('web')->plainTextToken;

        foreach (['javascript:alert(1)', 'data:image/png;base64,AAA', 'ftp://files.example.com/a.png'] as $badUrl) {
            $this->withToken($token)->patchJson('/api/v1/profile', [
                'full_name' => 'Valid Name',
                'profile_picture' => $badUrl,
            ])->assertUnprocessable()->assertJsonValidationErrors(['profile_picture']);
        }

        $this->withToken($token)->patchJson('/api/v1/profile', [
            'full_name' => 'Valid Name',
            'profile_picture' => 'https://cdn.example.com/'.str_repeat('a', 240).'.png',
        ])->assertUnprocessable()->assertJsonValidationErrors(['profile_picture']);

        // Omitting profile_picture on PATCH must preserve the existing URL
        $this->withToken($token)->patchJson('/api/v1/profile', [
            'full_name' => 'Only Name Updated',
        ])->assertOk()
            ->assertJsonPath('data.full_name', 'Only Name Updated')
            ->assertJsonPath('data.profile_picture', 'https://cdn.example.com/old.png');

        $this->withToken($token)->patchJson('/api/v1/profile', [
            'full_name' => 'Valid Name',
            'profile_picture' => null,
        ])->assertOk()->assertJsonPath('data.profile_picture', null);
    }

    public function test_update_password_validates_current_password_and_revokes_only_other_device_tokens(): void
    {
        $user = User::factory()->player()->create([
            'password' => Hash::make('CurrentPass123'),
        ]);

        $currentToken = $user->createToken('current-browser')->plainTextToken;
        $otherToken = $user->createToken('other-laptop')->plainTextToken;

        $this->withToken($currentToken)->putJson('/api/v1/profile/password', [
            'current_password' => 'WrongPass123',
            'password' => 'NewValidPass456',
            'password_confirmation' => 'NewValidPass456',
        ])->assertUnprocessable()->assertJsonValidationErrors(['current_password']);

        $this->withToken($currentToken)->putJson('/api/v1/profile/password', [
            'current_password' => 'CurrentPass123',
            'password' => 'weak',
            'password_confirmation' => 'weak',
        ])->assertUnprocessable()->assertJsonValidationErrors(['password']);

        $this->withToken($currentToken)->putJson('/api/v1/profile/password', [
            'current_password' => 'CurrentPass123',
            'password' => 'NewValidPass456',
            'password_confirmation' => 'NewValidPass456',
        ])->assertOk();

        $this->assertTrue(Hash::check('NewValidPass456', $user->fresh()->password));

        $log = AuditLog::query()
            ->where('actor_id', $user->id)
            ->where('action', 'profile.password_updated')
            ->first();

        $this->assertNotNull($log);
        $encoded = json_encode([$log->old_values, $log->new_values]);
        $this->assertStringNotContainsString('CurrentPass123', (string) $encoded);
        $this->assertStringNotContainsString('NewValidPass456', (string) $encoded);

        app('auth')->forgetGuards();

        $this->withToken($currentToken)->getJson('/api/v1/auth/me')->assertOk();
        app('auth')->forgetGuards();
        $this->withToken($otherToken)->getJson('/api/v1/auth/me')->assertUnauthorized();
    }

    public function test_unauthenticated_unverified_or_suspended_users_cannot_access_profile_endpoints(): void
    {
        $this->patchJson('/api/v1/profile', ['full_name' => 'Anon'])->assertUnauthorized();
        $this->putJson('/api/v1/profile/password', [])->assertUnauthorized();

        $unverified = User::factory()->player()->unverified()->create();
        $unverifiedToken = $unverified->createToken('web')->plainTextToken;

        $this->withToken($unverifiedToken)
            ->patchJson('/api/v1/profile', ['full_name' => 'Still Unverified'])
            ->assertForbidden()
            ->assertJsonPath('code', 'EMAIL_NOT_VERIFIED');

        $suspended = User::factory()->player()->suspended()->create();
        $suspendedToken = $suspended->createToken('web')->plainTextToken;

        app('auth')->forgetGuards();

        $this->withToken($suspendedToken)
            ->putJson('/api/v1/profile/password', [
                'current_password' => 'password',
                'password' => 'NewValidPass456',
                'password_confirmation' => 'NewValidPass456',
            ])
            ->assertForbidden()
            ->assertJsonPath('code', 'ACCOUNT_SUSPENDED');

        app('auth')->forgetGuards();

        $activeUser = User::factory()->player()->create([
            'password' => Hash::make('OldPass123'),
        ]);
        Sanctum::actingAs($activeUser);

        $this->putJson('/api/v1/profile/password', [
            'current_password' => 'OldPass123',
            'password' => 'NewValidPass456',
            'password_confirmation' => 'NewValidPass456',
        ])->assertOk();
    }
}
