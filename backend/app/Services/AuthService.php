<?php

namespace App\Services;

use App\Enums\AccountStatus;
use App\Models\Role;
use App\Models\User;
use Illuminate\Auth\Events\Verified;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\PersonalAccessToken;
use RuntimeException;
use Symfony\Component\HttpFoundation\Response;

/**
 * Handles user registration, constant-time login, verification, password resets, and logout.
 */
class AuthService
{
    private static ?string $dummyHash = null;

    private static ?int $dummyHashRounds = null;

    public function __construct(
        private readonly AuditLogService $auditLogService,
    ) {}

    /**
     * @param  array<string, mixed>  $validated
     */
    public function register(array $validated): User
    {
        try {
            return DB::transaction(function () use ($validated): User {
                $playerRole = Role::query()->where('slug', 'player')->first();

                if (! $playerRole instanceof Role) {
                    throw new RuntimeException('Required "player" role is missing from the roles table.');
                }

                $user = new User([
                    'full_name' => $validated['full_name'],
                    'username' => $validated['username'],
                    'email' => Str::lower(trim((string) $validated['email'])),
                    'password' => $validated['password'],
                ]);
                $user->account_status = AccountStatus::Active;
                $user->save();

                $user->roles()->syncWithoutDetaching([$playerRole->id]);
                $user->load(['roles:id,slug,name', 'developerProfile']);

                $this->auditLogService->record(
                    action: 'auth.registered',
                    auditable: $user,
                    actor: $user,
                    newValues: [
                        'roles' => ['player'],
                        'account_status' => AccountStatus::Active->value,
                    ],
                );

                DB::afterCommit(function () use ($user): void {
                    $user->sendEmailVerificationNotification();
                });

                return $user;
            });
        } catch (UniqueConstraintViolationException $exception) {
            $message = strtolower($exception->getMessage());

            if (str_contains($message, 'username')) {
                throw ValidationException::withMessages([
                    'username' => ['The username has already been taken.'],
                ]);
            }

            throw ValidationException::withMessages([
                'email' => ['The email has already been taken.'],
            ]);
        }
    }

    /**
     * @return array{token: string, token_type: string, user: User}
     */
    public function login(string $email, string $password, string $deviceName = 'api-token'): array
    {
        $normalizedEmail = Str::lower(trim($email));

        $user = User::query()
            ->where('email', $normalizedEmail)
            ->first();

        if (! $user instanceof User) {
            Hash::check($password, $this->getDummyBcryptHash());

            Log::warning('auth.login_failed_unknown_email', [
                'email_masked' => $this->maskEmail($normalizedEmail),
                'email_hash' => hash('sha256', $normalizedEmail),
                'ip' => $this->resolveRequestIp(),
            ]);

            $this->abortJson('Invalid email or password.', 'INVALID_CREDENTIALS', Response::HTTP_UNAUTHORIZED);
        }

        if (! Hash::check($password, $user->password)) {
            $this->auditLogService->record(
                action: 'auth.login_failed',
                auditable: $user,
                actor: null,
                newValues: [
                    'email' => $normalizedEmail,
                    'reason' => 'invalid_credentials',
                ],
            );

            $this->abortJson('Invalid email or password.', 'INVALID_CREDENTIALS', Response::HTTP_UNAUTHORIZED);
        }

        return DB::transaction(function () use ($user, $deviceName): array {
            $lockedUser = User::query()
                ->with(['roles:id,slug,name', 'developerProfile'])
                ->whereKey($user->id)
                ->lockForUpdate()
                ->first();

            if (! $lockedUser instanceof User) {
                $this->abortJson('Invalid email or password.', 'INVALID_CREDENTIALS', Response::HTTP_UNAUTHORIZED);
            }

            if ($lockedUser->account_status === AccountStatus::Suspended) {
                $this->abortJson('Your account has been suspended.', 'ACCOUNT_SUSPENDED', Response::HTTP_FORBIDDEN);
            }

            if (! $lockedUser->hasVerifiedEmail()) {
                $this->abortJson('Please verify your email address before logging in.', 'EMAIL_NOT_VERIFIED', Response::HTTP_FORBIDDEN);
            }

            $plainTextToken = $lockedUser->createToken($deviceName)->plainTextToken;

            $this->auditLogService->record(
                action: 'auth.login',
                auditable: $lockedUser,
                actor: $lockedUser,
                newValues: ['device_name' => $deviceName],
            );

            return [
                'token' => $plainTextToken,
                'token_type' => 'Bearer',
                'user' => $lockedUser,
            ];
        });
    }

    /**
     * @return array{verified: bool, already_verified: bool, user: User}
     */
    public function verifyEmail(int $userId, string $hash): array
    {
        return DB::transaction(function () use ($userId, $hash): array {
            $user = User::query()
                ->whereKey($userId)
                ->lockForUpdate()
                ->firstOrFail();

            if (! hash_equals(sha1($user->getEmailForVerification()), $hash)) {
                $this->abortJson('Invalid verification hash.', 'INVALID_VERIFICATION_HASH', Response::HTTP_FORBIDDEN);
            }

            if ($user->account_status === AccountStatus::Suspended) {
                $this->abortJson('Your account has been suspended.', 'ACCOUNT_SUSPENDED', Response::HTTP_FORBIDDEN);
            }

            if ($user->hasVerifiedEmail()) {
                return [
                    'verified' => true,
                    'already_verified' => true,
                    'user' => $user,
                ];
            }

            $user->markEmailAsVerified();
            event(new Verified($user));

            $this->auditLogService->record(
                action: 'auth.email_verified',
                auditable: $user,
                actor: $user,
                newValues: ['email_verified_at' => $user->email_verified_at?->toIso8601String()],
            );

            return [
                'verified' => true,
                'already_verified' => false,
                'user' => $user,
            ];
        });
    }

    public function resendVerification(string $email): void
    {
        $user = User::query()
            ->where('email', Str::lower(trim($email)))
            ->first();

        if ($user instanceof User && $user->account_status === AccountStatus::Active && ! $user->hasVerifiedEmail()) {
            $user->sendEmailVerificationNotification();
        }
    }

    public function sendResetLink(string $email): void
    {
        $normalizedEmail = Str::lower(trim($email));

        $user = User::query()
            ->where('email', $normalizedEmail)
            ->first();

        if (! $user instanceof User || $user->account_status === AccountStatus::Suspended) {
            return;
        }

        Password::broker()->sendResetLink(['email' => $normalizedEmail]);
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    public function resetPassword(array $validated): void
    {
        $normalizedEmail = Str::lower(trim((string) $validated['email']));

        $status = Password::broker()->reset(
            [
                'email' => $normalizedEmail,
                'password' => $validated['password'],
                'password_confirmation' => $validated['password_confirmation'] ?? $validated['password'],
                'token' => $validated['token'],
            ],
            function (User $user, string $password): void {
                DB::transaction(function () use ($user, $password): void {
                    $lockedUser = User::query()
                        ->whereKey($user->id)
                        ->lockForUpdate()
                        ->firstOrFail();

                    if ($lockedUser->account_status === AccountStatus::Suspended) {
                        $this->abortJson('Your account has been suspended.', 'ACCOUNT_SUSPENDED', Response::HTTP_FORBIDDEN);
                    }

                    $lockedUser->forceFill(['password' => $password])->save();
                    $lockedUser->tokens()->delete();

                    $this->auditLogService->record(
                        action: 'auth.password_reset',
                        auditable: $lockedUser,
                        actor: $lockedUser,
                        newValues: ['tokens_revoked' => true],
                    );
                });
            },
        );

        if ($status !== Password::PASSWORD_RESET) {
            $errorMessage = in_array($status, [Password::INVALID_USER, Password::INVALID_TOKEN], true)
                ? __(Password::INVALID_TOKEN)
                : __($status);

            throw ValidationException::withMessages([
                'token' => [$errorMessage],
            ]);
        }
    }

    public function logout(User $user): void
    {
        DB::transaction(function () use ($user): void {
            $token = $user->currentAccessToken();

            if ($token instanceof PersonalAccessToken) {
                $token->delete();
            }

            $this->auditLogService->record(
                action: 'auth.logout',
                auditable: $user,
                actor: $user,
            );
        });
    }

    private function getDummyBcryptHash(): string
    {
        $rounds = (int) config('hashing.bcrypt.rounds', 12);

        if (self::$dummyHash === null || self::$dummyHashRounds !== $rounds) {
            self::$dummyHash = Hash::make('igrs-timing-protection-sentinel');
            self::$dummyHashRounds = $rounds;
        }

        return self::$dummyHash;
    }

    private function maskEmail(string $email): string
    {
        if (! str_contains($email, '@')) {
            return '***';
        }

        [$local, $domain] = explode('@', $email, 2);

        return substr($local, 0, 1).'***@'.$domain;
    }

    private function resolveRequestIp(): ?string
    {
        return app()->bound('request') ? request()->ip() : null;
    }

    private function abortJson(string $message, string $code, int $status): never
    {
        throw new HttpResponseException(response()->json([
            'message' => $message,
            'code' => $code,
        ], $status));
    }
}
