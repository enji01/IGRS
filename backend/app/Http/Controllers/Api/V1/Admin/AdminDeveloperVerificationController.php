<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\DeveloperVerificationStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\VerifyDeveloperProfileRequest;
use App\Http\Resources\Api\V1\DeveloperProfileResource;
use App\Models\DeveloperProfile;
use App\Models\User;
use App\Services\DeveloperVerificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

/**
 * @tags Admin Developer Verification
 */
class AdminDeveloperVerificationController extends Controller
{
    public function __construct(
        private readonly DeveloperVerificationService $developerVerificationService,
    ) {}

    /**
     * List and filter developer studio verification queue entries with FIFO pagination.
     *
     * Restricted to active verified Administrators; defaults to pending queue when verification_status filter is omitted.
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $rawStatus = $request->query('verification_status');
        $normalizedInput = [
            'verification_status' => is_string($rawStatus) ? Str::lower(trim($rawStatus)) : $rawStatus,
            'search' => $request->query('search'),
            'per_page' => $request->query('per_page'),
        ];

        $filters = Validator::make($normalizedInput, [
            'verification_status' => ['nullable', 'string', 'in:all,pending,verified,rejected'],
            'search' => ['nullable', 'string', 'max:100'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ])->validate();

        return DeveloperProfileResource::collection(
            $this->developerVerificationService->listDeveloperProfiles($filters),
        );
    }

    /**
     * Approve or reject a pending developer studio verification request atomically.
     *
     * Enforces self-verification prevention, row-level locking across profile and user tables, non-destructive developer role attachment on approval, and immutable audit logging.
     *
     * @response array{message: string, data: DeveloperProfileResource}
     */
    public function verify(VerifyDeveloperProfileRequest $request, DeveloperProfile $developerProfile): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $validated = $request->validated();

        $updatedProfile = $this->developerVerificationService->verifyProfile(
            actor: $actor,
            profile: $developerProfile,
            targetStatus: DeveloperVerificationStatus::from($validated['verification_status']),
            rejectionReason: $validated['rejection_reason'] ?? null,
        );

        return response()->json([
            'message' => 'Developer verification decision recorded successfully.',
            'data' => new DeveloperProfileResource($updatedProfile),
        ]);
    }
}
