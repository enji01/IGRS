<?php

namespace App\Http\Controllers\Api\V1\Developer;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Developer\StoreDeveloperProfileRequest;
use App\Http\Requests\Api\V1\Developer\UpdateDeveloperProfileRequest;
use App\Http\Resources\Api\V1\DeveloperProfileResource;
use App\Models\User;
use App\Services\DeveloperVerificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * @tags Developer Profile
 */
class DeveloperProfileController extends Controller
{
    public function __construct(
        private readonly DeveloperVerificationService $developerVerificationService,
    ) {}

    /**
     * Retrieve the authenticated user's developer studio profile and verification status.
     *
     * Returns studio details and rejection reason if rejected while masking reviewer identity from external applicants.
     *
     * @response array{message: string, data: DeveloperProfileResource}
     */
    public function show(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $profile = $this->developerVerificationService->getOwnProfile($user);

        return response()->json([
            'message' => 'Developer profile retrieved successfully.',
            'data' => new DeveloperProfileResource($profile),
        ]);
    }

    /**
     * Register a new developer studio profile with initial pending verification status.
     *
     * Requires an active email-verified account; assigns pending status without granting the developer role until approved by an Administrator.
     *
     * @response array{message: string, data: DeveloperProfileResource}
     */
    public function store(StoreDeveloperProfileRequest $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $profile = $this->developerVerificationService->registerProfile($user, $request->validated());

        return response()->json([
            'message' => 'Developer profile registered successfully and awaits administrator verification.',
            'data' => new DeveloperProfileResource($profile),
        ], Response::HTTP_CREATED);
    }

    /**
     * Resubmit a rejected studio profile or update operational contacts on a verified profile.
     *
     * Rejects changes while verification is pending (409) and enforces immutability of studio_name and country once verified (422).
     *
     * @response array{message: string, data: DeveloperProfileResource}
     */
    public function update(UpdateDeveloperProfileRequest $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $profile = $this->developerVerificationService->updateOwnProfile($user, $request->validated());

        return response()->json([
            'message' => 'Developer profile updated successfully.',
            'data' => new DeveloperProfileResource($profile),
        ]);
    }
}
