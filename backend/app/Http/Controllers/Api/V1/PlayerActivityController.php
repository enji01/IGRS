<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Community\PlayerActivityIndexRequest;
use App\Http\Resources\Api\V1\CommunityReportResource;
use App\Http\Resources\Api\V1\ContentFeedbackResource;
use App\Http\Resources\Api\V1\PlayerActivityRatingResource;
use App\Models\User;
use App\Services\CommunityFeedbackService;
use Illuminate\Http\JsonResponse;

/**
 * @tags Player Hub & Activity
 */
class PlayerActivityController extends Controller
{
    public function __construct(
        private readonly CommunityFeedbackService $feedbackService,
    ) {}

    /**
     * Retrieve the authenticated user's community activity summary and ratings, content feedbacks, and reports for /dashboard.
     *
     * @response array{
     *     message: string,
     *     data: array{
     *         tab: string,
     *         summary: array{ratings_count: int, feedbacks_count: int, reports_count: int},
     *         ratings: list<PlayerActivityRatingResource>,
     *         feedbacks: list<ContentFeedbackResource>,
     *         reports: list<CommunityReportResource>,
     *         meta: ?array{current_page: int, last_page: int, per_page: int, total: int}
     *     }
     * }
     */
    public function index(PlayerActivityIndexRequest $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $activity = $this->feedbackService->listPlayerActivity($user, $request->validated());

        return response()->json([
            'message' => 'Player activity retrieved successfully.',
            'data' => [
                'tab' => $activity['tab'],
                'summary' => $activity['summary'],
                'ratings' => PlayerActivityRatingResource::collection($activity['ratings']),
                'feedbacks' => ContentFeedbackResource::collection($activity['feedbacks']),
                'reports' => CommunityReportResource::collection($activity['reports']),
                'meta' => $activity['meta'],
            ],
        ]);
    }
}
