<?php

namespace Tests\Feature\Api\V1\Auth;

use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\URL;
use Tests\TestCase;

class EmailVerificationAndPasswordResetTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RoleSeeder::class);
    }

    public function test_verification_notification_generates_frontend_callback_url_and_relative_signature_verifies_across_hosts(): void
    {
        Notification::fake();

        $this->postJson('/api/v1/auth/register', [
            'full_name' => 'Maya Verifier',
            'username' => 'maya_verifier',
            'email' => 'maya@example.com',
            'password' => 'StrongPass123',
            'password_confirmation' => 'StrongPass123',
        ])->assertCreated();

        $user = User::query()->where('email', 'maya@example.com')->firstOrFail();

        $capturedQuery = [];

        Notification::assertSentTo($user, VerifyEmail::class, function (VerifyEmail $notification) use ($user, &$capturedQuery): bool {
            $mail = $notification->toMail($user);
            $frontendBase = rtrim((string) config('app.frontend_url'), '/');

            $this->assertStringStartsWith($frontendBase.'/verify-email?', (string) $mail->actionUrl);

            parse_str((string) parse_url((string) $mail->actionUrl, PHP_URL_QUERY), $capturedQuery);

            $this->assertSame((string) $user->id, $capturedQuery['id'] ?? null);
            $this->assertSame(sha1($user->getEmailForVerification()), $capturedQuery['hash'] ?? null);
            $this->assertArrayHasKey('expires', $capturedQuery);
            $this->assertArrayHasKey('signature', $capturedQuery);

            return true;
        });

        // Simulate verification request routed via a different host/proxy than APP_URL (D2-A).
        $verifyPath = sprintf(
            'http://127.0.0.1:8000/api/v1/auth/verify-email/%s/%s?expires=%s&signature=%s',
            $capturedQuery['id'],
            $capturedQuery['hash'],
            $capturedQuery['expires'],
            $capturedQuery['signature'],
        );

        $this->getJson($verifyPath)
            ->assertOk()
            ->assertJsonPath('data.verified', true);

        $user->refresh();
        $this->assertNotNull($user->email_verified_at);
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $user->id,
            'action' => 'auth.email_verified',
            'auditable_id' => $user->id,
        ]);

        // Repeat call remains idempotent 200 OK.
        $this->getJson($verifyPath)
            ->assertOk()
            ->assertJsonPath('data.verified', true);
    }

    public function test_verify_email_rejects_invalid_hash_tampered_signature_expired_link_and_suspended_user(): void
    {
        $unverified = User::factory()->player()->unverified()->create();

        $relativePath = URL::temporarySignedRoute(
            'api.v1.auth.verify-email',
            now()->addMinutes(30),
            ['id' => $unverified->id, 'hash' => sha1($unverified->getEmailForVerification())],
            absolute: false,
        );

        // Tamper signature
        $this->getJson($relativePath.'tampered')->assertForbidden();

        // Tamper hash (with valid signature for wrong hash path check)
        $wrongHashSigned = URL::temporarySignedRoute(
            'api.v1.auth.verify-email',
            now()->addMinutes(30),
            ['id' => $unverified->id, 'hash' => sha1('wrong@example.com')],
            absolute: false,
        );
        $this->getJson($wrongHashSigned)->assertForbidden();

        // Expired signature
        $expiredSigned = URL::temporarySignedRoute(
            'api.v1.auth.verify-email',
            now()->subMinute(),
            ['id' => $unverified->id, 'hash' => sha1($unverified->getEmailForVerification())],
            absolute: false,
        );
        $this->getJson($expiredSigned)->assertForbidden();

        // Suspended account cannot verify even with a valid signature
        $suspended = User::factory()->player()->unverified()->suspended()->create();
        $suspendedSigned = URL::temporarySignedRoute(
            'api.v1.auth.verify-email',
            now()->addMinutes(30),
            ['id' => $suspended->id, 'hash' => sha1($suspended->getEmailForVerification())],
            absolute: false,
        );

        $this->getJson($suspendedSigned)
            ->assertForbidden()
            ->assertJsonPath('code', 'ACCOUNT_SUSPENDED');

        $this->assertNull($suspended->fresh()->email_verified_at);
    }

    public function test_resend_verification_is_anti_enumeration_and_only_sends_to_active_unverified_users(): void
    {
        Notification::fake();

        $unverified = User::factory()->player()->unverified()->create(['email' => 'pending@example.com']);
        $verified = User::factory()->player()->create(['email' => 'done@example.com']);
        $suspended = User::factory()->player()->unverified()->suspended()->create(['email' => 'blocked@example.com']);

        $res1 = $this->postJson('/api/v1/auth/email/verification-notification', ['email' => 'pending@example.com'])->assertOk();
        $res2 = $this->postJson('/api/v1/auth/email/verification-notification', ['email' => 'done@example.com'])->assertOk();
        $res3 = $this->postJson('/api/v1/auth/email/verification-notification', ['email' => 'missing@example.com'])->assertOk();
        $res4 = $this->postJson('/api/v1/auth/email/verification-notification', ['email' => 'blocked@example.com'])->assertOk();

        $this->assertSame($res1->json('message'), $res2->json('message'));
        $this->assertSame($res1->json('message'), $res3->json('message'));
        $this->assertSame($res1->json('message'), $res4->json('message'));

        Notification::assertSentTo($unverified, VerifyEmail::class);
        Notification::assertNotSentTo($verified, VerifyEmail::class);
        Notification::assertNotSentTo($suspended, VerifyEmail::class);
    }

    public function test_forgot_and_reset_password_revokes_all_tokens_and_blocks_suspended_accounts(): void
    {
        Notification::fake();

        $user = User::factory()->player()->create([
            'email' => 'reset.me@example.com',
            'password' => Hash::make('OldPass123'),
        ]);
        $suspended = User::factory()->player()->suspended()->create([
            'email' => 'reset.suspended@example.com',
            'password' => Hash::make('OldPass123'),
        ]);

        $token1 = $user->createToken('web')->plainTextToken;
        $token2 = $user->createToken('mobile')->plainTextToken;

        $forgotValid = $this->postJson('/api/v1/auth/forgot-password', ['email' => '  Reset.Me@Example.COM '])
            ->assertOk()
            ->assertJsonMissingPath('data.token');
        $forgotSuspended = $this->postJson('/api/v1/auth/forgot-password', ['email' => $suspended->email])->assertOk();
        $forgotMissing = $this->postJson('/api/v1/auth/forgot-password', ['email' => 'nobody@example.com'])->assertOk();

        $this->assertSame($forgotValid->json('message'), $forgotSuspended->json('message'));
        $this->assertSame($forgotValid->json('message'), $forgotMissing->json('message'));

        Notification::assertSentTo($user, ResetPassword::class, function (ResetPassword $notification) use ($user): bool {
            $mail = $notification->toMail($user);
            $frontendBase = rtrim((string) config('app.frontend_url'), '/');

            $this->assertStringStartsWith($frontendBase.'/reset-password?', (string) $mail->actionUrl);
            parse_str((string) parse_url((string) $mail->actionUrl, PHP_URL_QUERY), $query);

            $this->assertSame($notification->token, $query['token'] ?? null);
            $this->assertSame($user->email, $query['email'] ?? null);

            return true;
        });
        Notification::assertNotSentTo($suspended, ResetPassword::class);

        $brokerToken = Password::broker()->createToken($user);

        // Invalid token & unknown email must return uniform 422 message (anti-enumeration)
        $invalidTokenResponse = $this->postJson('/api/v1/auth/reset-password', [
            'token' => 'invalid-token',
            'email' => $user->email,
            'password' => 'NewSecret123',
            'password_confirmation' => 'NewSecret123',
        ])->assertUnprocessable();

        $unknownEmailResponse = $this->postJson('/api/v1/auth/reset-password', [
            'token' => 'invalid-token',
            'email' => 'nonexistent@example.com',
            'password' => 'NewSecret123',
            'password_confirmation' => 'NewSecret123',
        ])->assertUnprocessable();

        $suspendedWrongTokenResponse = $this->postJson('/api/v1/auth/reset-password', [
            'token' => 'invalid-token',
            'email' => $suspended->email,
            'password' => 'NewSecret123',
            'password_confirmation' => 'NewSecret123',
        ])->assertUnprocessable();

        $this->assertSame($invalidTokenResponse->json('errors.token'), $unknownEmailResponse->json('errors.token'));
        $this->assertSame($invalidTokenResponse->json('errors.token'), $suspendedWrongTokenResponse->json('errors.token'));

        // Valid token resets password and revokes ALL Sanctum tokens
        $this->postJson('/api/v1/auth/reset-password', [
            'token' => $brokerToken,
            'email' => '  RESET.ME@EXAMPLE.COM ',
            'password' => 'NewSecret123',
            'password_confirmation' => 'NewSecret123',
        ])->assertOk();

        $this->assertTrue(Hash::check('NewSecret123', $user->fresh()->password));
        $this->assertDatabaseCount('personal_access_tokens', 0);
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $user->id,
            'action' => 'auth.password_reset',
        ]);

        app('auth')->forgetGuards();
        $this->withToken($token1)->getJson('/api/v1/auth/me')->assertUnauthorized();
        $this->withToken($token2)->getJson('/api/v1/auth/me')->assertUnauthorized();

        // Suspended account cannot reset password even with a broker token
        $suspendedToken = Password::broker()->createToken($suspended);
        $this->postJson('/api/v1/auth/reset-password', [
            'token' => $suspendedToken,
            'email' => $suspended->email,
            'password' => 'NewSecret123',
            'password_confirmation' => 'NewSecret123',
        ])->assertForbidden()->assertJsonPath('code', 'ACCOUNT_SUSPENDED');

        $this->assertTrue(Hash::check('OldPass123', $suspended->fresh()->password));
    }

    public function test_reset_password_rate_limiter_normalizes_email_case(): void
    {
        $user = User::factory()->player()->create(['email' => 'limit.reset@example.com']);

        for ($i = 0; $i < 5; $i++) {
            $email = $i % 2 === 0 ? 'limit.reset@example.com' : ' LIMIT.RESET@EXAMPLE.COM ';
            $this->postJson('/api/v1/auth/reset-password', [
                'token' => 'bad-token',
                'email' => $email,
                'password' => 'NewPass123',
                'password_confirmation' => 'NewPass123',
            ])->assertUnprocessable();
        }

        $this->postJson('/api/v1/auth/reset-password', [
            'token' => 'bad-token',
            'email' => 'limit.reset@example.com',
            'password' => 'NewPass123',
            'password_confirmation' => 'NewPass123',
        ])->assertTooManyRequests();
    }
}
