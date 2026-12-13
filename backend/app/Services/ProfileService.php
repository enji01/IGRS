<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\PersonalAccessToken;

/**
 * Manages self-service profile updates and password rotation.
 */
class ProfileService
{
    public function __construct(
        private readonly AuditLogService $auditLogService,
    ) {}

    /**
     * @param  array<string, mixed>  $validated
     */
    public function updateProfile(User $user, array $validated): User
    {
        return DB::transaction(function () use ($user, $validated): User {
            $lockedUser = User::query()
                ->whereKey($user->id)
                ->lockForUpdate()
                ->firstOrFail();

            $oldValues = [
                'full_name' => $lockedUser->full_name,
                'profile_picture' => $lockedUser->profile_picture,
            ];

            $lockedUser->full_name = (string) $validated['full_name'];

            if (array_key_exists('profile_picture', $validated)) {
                $lockedUser->profile_picture = $validated['profile_picture'];
            }

            $lockedUser->save();
            $lockedUser->load(['roles:id,slug,name', 'developerProfile']);

            $this->auditLogService->record(
                action: 'profile.updated',
                auditable: $lockedUser,
                actor: $lockedUser,
                oldValues: $oldValues,
                newValues: [
                    'full_name' => $lockedUser->full_name,
                    'profile_picture' => $lockedUser->profile_picture,
                ],
            );

            return $lockedUser;
        });
    }

    public function updatePassword(User $user, string $newPassword): void
    {
        DB::transaction(function () use ($user, $newPassword): void {
            $lockedUser = User::query()
                ->whereKey($user->id)
                ->lockForUpdate()
                ->firstOrFail();

            $currentToken = $user->currentAccessToken();
            $currentTokenId = $currentToken instanceof PersonalAccessToken ? $currentToken->getKey() : null;

            $lockedUser->forceFill(['password' => $newPassword])->save();

            if ($currentTokenId !== null) {
                $lockedUser->tokens()->where('id', '!=', $currentTokenId)->delete();
            } else {
                $lockedUser->tokens()->delete();
            }

            $this->auditLogService->record(
                action: 'profile.password_updated',
                auditable: $lockedUser,
                actor: $lockedUser,
                newValues: ['tokens_revoked_except_current' => true],
            );
        });
    }
}
