<?php

namespace Tests\Feature\Api\V1\Auth;

use App\Enums\AccountStatus;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AuthRegistrationAndLoginTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RoleSeeder::class);
    }

    public function test_guest_can_register_as_player_only_and_verification_email_uses_frontend_url_without_leaking_tokens(): void
    {
        Notification::fake();

        $response = $this->postJson('/api/v1/auth/register', [
            'full_name' => 'Raka Pratama',
            'username' => 'RakaPlayer99',
            'email' => '  Raka@Example.COM ',
            'password' => 'SecretPass123',
            'password_confirmation' => 'SecretPass123',
            // Spoofing attempts that must be ignored server-side:
            'role_slugs' => ['admin', 'evaluator'],
            'role' => 'admin',
            'account_status' => 'suspended',
            'email_verified_at' => now()->toIso8601String(),
        ]);

        $response->assertCreated()
            ->assertJsonStructure([
                'message',
                'data' => [
                    'user' => ['id', 'full_name', 'username', 'email', 'account_status', 'roles'],
                ],
            ])
            ->assertJsonMissingPath('data.token')
            ->assertJsonMissingPath('data.verification_url');

        $user = User::query()->where('email', 'raka@example.com')->first();
        $this->assertNotNull($user);
        $this->assertSame(AccountStatus::Active, $user->account_status);
        $this->assertNull($user->email_verified_at);
        $this->assertSame(['player'], $user->roles()->pluck('slug')->all());

        Notification::assertSentTo($user, VerifyEmail::class);
    }

    public function test_register_enforces_password_complexity_and_uniqueness_including_soft_deleted_users(): void
    {
        Notification::fake();

        $softDeleted = User::factory()->player()->create([
            'username' => 'oldgamer',
            'email' => 'oldgamer@example.com',
        ]);
        $softDeleted->delete();

        $weakPasswordResponse = $this->postJson('/api/v1/auth/register', [
            'full_name' => 'Test User',
            'username' => 'valid_user_1',
            'email' => 'newuser@example.com',
            'password' => 'onlyletters',
            'password_confirmation' => 'onlyletters',
        ]);
        $weakPasswordResponse->assertUnprocessable()->assertJsonValidationErrors(['password']);

        $duplicateSoftDeletedResponse = $this->postJson('/api/v1/auth/register', [
            'full_name' => 'Test User',
            'username' => 'oldgamer',
            'email' => 'oldgamer@example.com',
            'password' => 'ValidPass123',
            'password_confirmation' => 'ValidPass123',
        ]);
        $duplicateSoftDeletedResponse->assertUnprocessable()
            ->assertJsonValidationErrors(['username', 'email']);

        Notification::assertNothingSent();
    }

    public function test_register_fails_with_server_error_rather_than_404_when_player_role_is_not_seeded(): void
    {
        Notification::fake();
        Role::query()->where('slug', 'player')->delete();

        $response = $this->postJson('/api/v1/auth/register', [
            'full_name' => 'No Role Seeder',
            'username' => 'norole_user',
            'email' => 'norole@example.com',
            'password' => 'ValidPass123',
            'password_confirmation' => 'ValidPass123',
        ]);

        $response->assertStatus(500);
        $this->assertDatabaseMissing('users', ['email' => 'norole@example.com']);
        Notification::assertNothingSent();
    }

    public function test_active_verified_user_can_login_with_normalized_email_and_creates_audit_log(): void
    {
        $user = User::factory()->player()->create([
            'email' => 'verified.player@example.com',
            'password' => Hash::make('StrongPass123'),
        ]);

        $response = $this->postJson('/api/v1/auth/login', [
            'email' => '  Verified.Player@Example.COM ',
            'password' => 'StrongPass123',
            'device_name' => 'Chrome Windows',
        ]);

        $response->assertOk()
            ->assertJsonPath('data.token_type', 'Bearer')
            ->assertJsonPath('data.user.email', 'verified.player@example.com');

        $this->assertIsString($response->json('data.token'));
        $this->assertDatabaseHas('personal_access_tokens', [
            'tokenable_type' => User::class,
            'tokenable_id' => $user->id,
            'name' => 'Chrome Windows',
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $user->id,
            'action' => 'auth.login',
            'auditable_type' => User::class,
            'auditable_id' => $user->id,
        ]);
    }

    public function test_login_handles_wrong_password_and_unknown_email_uniformly_without_breaking_audit_logs(): void
    {
        $user = User::factory()->player()->create([
            'email' => 'real.user@example.com',
            'password' => Hash::make('CorrectPass123'),
        ]);

        $wrongPasswordResponse = $this->postJson('/api/v1/auth/login', [
            'email' => 'real.user@example.com',
            'password' => 'WrongPass999',
        ]);

        $wrongPasswordResponse->assertUnauthorized()
            ->assertJsonStructure(['message']);

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'auth.login_failed',
            'auditable_type' => User::class,
            'auditable_id' => $user->id,
        ]);

        Log::spy();

        $unknownEmailResponse = $this->postJson('/api/v1/auth/login', [
            'email' => 'ghost.nobody@example.com',
            'password' => 'AnyPass123',
        ]);

        $unknownEmailResponse->assertUnauthorized()
            ->assertJsonPath('message', $wrongPasswordResponse->json('message'));

        $this->assertDatabaseMissing('audit_logs', [
            'action' => 'auth.login_failed',
            'auditable_id' => 0,
        ]);
        Log::shouldHaveReceived('warning')->withArgs(
            fn (string $message, array $context): bool => $message === 'auth.login_failed_unknown_email'
                && ! str_contains((string) json_encode($context), 'ghost.nobody@example.com')
                && ($context['email_hash'] ?? null) === hash('sha256', 'ghost.nobody@example.com')
        );
    }

    public function test_login_enforces_401_before_403_and_blocks_unverified_suspended_or_deleted_accounts(): void
    {
        $unverified = User::factory()->player()->unverified()->create([
            'email' => 'unverified@example.com',
            'password' => Hash::make('SecretPass123'),
        ]);

        $suspended = User::factory()->player()->suspended()->create([
            'email' => 'suspended@example.com',
            'password' => Hash::make('SecretPass123'),
        ]);

        $deleted = User::factory()->player()->create([
            'email' => 'deleted.login@example.com',
            'password' => Hash::make('SecretPass123'),
        ]);
        $deleted->delete();

        // Wrong password on unverified/suspended must yield 401 (no state leak before auth).
        $this->postJson('/api/v1/auth/login', [
            'email' => $unverified->email,
            'password' => 'WrongPassword1',
        ])->assertUnauthorized();

        $this->postJson('/api/v1/auth/login', [
            'email' => $suspended->email,
            'password' => 'WrongPassword1',
        ])->assertUnauthorized();

        // Correct password reveals explicit 403 account status code.
        $this->postJson('/api/v1/auth/login', [
            'email' => $unverified->email,
            'password' => 'SecretPass123',
        ])->assertForbidden()->assertJsonPath('code', 'EMAIL_NOT_VERIFIED');

        $this->postJson('/api/v1/auth/login', [
            'email' => $suspended->email,
            'password' => 'SecretPass123',
        ])->assertForbidden()->assertJsonPath('code', 'ACCOUNT_SUSPENDED');

        $this->postJson('/api/v1/auth/login', [
            'email' => $deleted->email,
            'password' => 'SecretPass123',
        ])->assertUnauthorized();
    }

    public function test_login_rate_limiter_normalizes_email_case_to_prevent_bypass(): void
    {
        User::factory()->player()->create([
            'email' => 'ratelimit@example.com',
            'password' => Hash::make('CorrectPass123'),
        ]);

        $variants = [
            'ratelimit@example.com',
            'RateLimit@example.com',
            ' RATELIMIT@EXAMPLE.COM ',
            'ratelimit@Example.com',
            'RaTeLiMiT@example.com',
        ];

        foreach ($variants as $emailVariant) {
            $this->postJson('/api/v1/auth/login', [
                'email' => $emailVariant,
                'password' => 'WrongPass123',
            ])->assertUnauthorized();
        }

        $this->postJson('/api/v1/auth/login', [
            'email' => 'ratelimit@example.com',
            'password' => 'CorrectPass123',
        ])->assertTooManyRequests();
    }

    public function test_me_and_logout_enforce_active_verified_middleware_and_single_token_revocation(): void
    {
        $this->getJson('/api/v1/auth/me')->assertUnauthorized();

        $developer = User::factory()->verifiedDeveloper()->create();
        $tokenA = $developer->createToken('device-a')->plainTextToken;
        $tokenB = $developer->createToken('device-b')->plainTextToken;

        $this->withToken($tokenA)
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.email', $developer->email)
            ->assertJsonStructure([
                'message',
                'data' => ['id', 'full_name', 'username', 'email', 'account_status', 'roles', 'developer_profile'],
            ]);

        $this->withToken($tokenA)
            ->postJson('/api/v1/auth/logout')
            ->assertOk();

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $developer->id,
            'action' => 'auth.logout',
        ]);

        // Ensure token A is revoked while token B remains active.
        app('auth')->forgetGuards();

        $this->withToken($tokenA)->getJson('/api/v1/auth/me')->assertUnauthorized();
        $this->withToken($tokenB)->getJson('/api/v1/auth/me')->assertOk();

        app('auth')->forgetGuards();

        $unverified = User::factory()->player()->unverified()->create();
        $unverifiedToken = $unverified->createToken('unverified')->plainTextToken;
        $this->withToken($unverifiedToken)
            ->getJson('/api/v1/auth/me')
            ->assertForbidden()
            ->assertJsonPath('code', 'EMAIL_NOT_VERIFIED');
    }

    public function test_sanctum_token_expiration_config_and_transient_token_logout_guard(): void
    {
        $this->assertSame(10080, (int) config('sanctum.expiration'));

        $player = User::factory()->player()->create();
        $expiredPlainToken = $player->createToken('old-session')->plainTextToken;

        $player->tokens()->update([
            'created_at' => now()->subMinutes(10081),
        ]);

        $this->withToken($expiredPlainToken)
            ->getJson('/api/v1/auth/me')
            ->assertUnauthorized();

        app('auth')->forgetGuards();

        Sanctum::actingAs($player);

        $this->postJson('/api/v1/auth/logout')->assertOk();
    }
}
