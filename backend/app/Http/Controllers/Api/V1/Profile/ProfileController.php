<?php

namespace App\Http\Controllers\Api\V1\Profile;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Profile\UpdatePasswordRequest;
use App\Http\Requests\Api\V1\Profile\UpdateProfileRequest;
use App\Http\Resources\Api\V1\UserResource;
use App\Models\User;
use App\Services\ProfileService;
use Illuminate\Http\JsonResponse;

/**
 * @tags Profile
 */
class ProfileController extends Controller
{
    public function __construct(
        private readonly ProfileService $profileService,
    ) {}

    /**
     * Update the authenticated user's editable profile fields (username and email remain read-only).
     *
     * Persists full name and optional http/https avatar URL while recording before/after values in the audit trail.
     *
     * @response array{message: string, data: UserResource}
     */
    public function update(UpdateProfileRequest $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $updatedUser = $this->profileService->updateProfile($user, $request->validated());

        return response()->json([
            'message' => 'Profile updated successfully.',
            'data' => new UserResource($updatedUser),
        ]);
    }

    /**
     * Rotate the authenticated user's password and revoke all other active Sanctum tokens.
     *
     * Validates the current Sanctum-authenticated password and retains only the active device token.
     *
     * @response array{message: string}
     */
    public function updatePassword(UpdatePasswordRequest $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $this->profileService->updatePassword($user, $request->validated('password'));

        return response()->json([
            'message' => 'Password updated successfully.',
        ]);
    }
}
