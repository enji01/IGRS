<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Public\UpsertCommunityRatingRequest;
use App\Http\Resources\Api\V1\CommunityRatingResource;
use App\Models\User;
use App\Services\CommunityRatingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * @tags Community Ratings & Reviews
 */
class CommunityRatingController extends Controller
{
    public function __construct(
        private readonly CommunityRatingService $communityRatingService,
    ) {}

    /**
     * Check RULE-06 eligibility and retrieve the authenticated player's existing rating for a released game.
     *
     * @response array{
     *     message: string,
     *     data: array{
     *         can_rate: bool,
     *         conflict_code: ?string,
     *         conflict_reason: ?string,
     *         rating: ?CommunityRatingResource
     *     }
     * }
     */
    public function me(Request $request, string $slug): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $result = $this->communityRatingService->getEligibilityForUser($slug, $user);

        return response()->json([
            'message' => 'Community rating eligibility retrieved successfully.',
            'data' => [
                'can_rate' => $result['can_rate'],
                'conflict_code' => $result['conflict_code'],
                'conflict_reason' => $result['conflict_reason'],
                'rating' => $result['rating'] !== null
                    ? new CommunityRatingResource($result['rating'])
                    : null,
            ],
        ]);
    }

    /**
     * Create, update, or restore the authenticated player's single 5-aspect rating & optional review (RULE-06).
     *
     * @response array{
     *     message: string,
     *     data: array{
     *         rating: CommunityRatingResource,
     *         summary: array{
     *             total_ratings: int,
     *             overall_average: ?float,
     *             aspects: array{gameplay: ?float, visuals: ?float, audio: ?float, story: ?float, value: ?float},
     *             distribution: array<string, int>
     *         }
     *     }
     * }
     */
    public function upsert(UpsertCommunityRatingRequest $request, string $slug): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $result = $this->communityRatingService->upsertRating($slug, $user, $request->validated());

        return response()->json([
            'message' => 'Community rating saved successfully.',
            'data' => [
                'rating' => new CommunityRatingResource($result['rating']),
                'summary' => $result['summary'],
            ],
        ]);
    }

    /**
     * Soft-delete the authenticated player's own rating & review with immutable audit logging (RULE-11).
     *
     * @response array{
     *     message: string,
     *     data: array{
     *         summary: array{
     *             total_ratings: int,
     *             overall_average: ?float,
     *             aspects: array{gameplay: ?float, visuals: ?float, audio: ?float, story: ?float, value: ?float},
     *             distribution: array<string, int>
     *         }
     *     }
     * }
     */
    public function destroy(Request $request, string $slug): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $summary = $this->communityRatingService->deleteRating($slug, $user);

        return response()->json([
            'message' => 'Community rating deleted successfully.',
            'data' => [
                'summary' => $summary,
            ],
        ]);
    }
}
