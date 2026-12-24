<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Community\StoreCommunityReportRequest;
use App\Http\Requests\Api\V1\Community\StoreContentFeedbackRequest;
use App\Http\Resources\Api\V1\ClassificationIndicatorResource;
use App\Http\Resources\Api\V1\CommunityRatingResource;
use App\Http\Resources\Api\V1\CommunityReportResource;
use App\Http\Resources\Api\V1\ContentFeedbackResource;
use App\Models\User;
use App\Services\CommunityFeedbackService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * @tags Community Feedback & Reports
 */
class CommunityFeedbackController extends Controller
{
    public function __construct(
        private readonly CommunityFeedbackService $feedbackService,
    ) {}

    /**
     * Retrieve game feedback eligibility (RULE-06), active IGRS indicators, and recent community reviews for /games/{slug}/feedback.
     *
     * @response array{
     *     message: string,
     *     data: array{
     *         game: array{id: int, title: string, slug: string},
     *         can_submit_feedback: bool,
     *         feedback_conflict_code: ?string,
     *         feedback_conflict_reason: ?string,
     *         can_submit_report: bool,
     *         report_conflict_code: ?string,
     *         report_conflict_reason: ?string,
     *         indicators: list<ClassificationIndicatorResource>,
     *         recent_reviews: list<CommunityRatingResource>
     *     }
     * }
     */
    public function context(Request $request, string $slug): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $ctx = $this->feedbackService->getFeedbackContext($slug, $user);

        return response()->json([
            'message' => 'Community feedback context retrieved successfully.',
            'data' => [
                'game' => [
                    'id' => $ctx['game']->id,
                    'title' => $ctx['game']->title,
                    'slug' => $ctx['game']->slug,
                ],
                'can_submit_feedback' => $ctx['can_submit_feedback'],
                'feedback_conflict_code' => $ctx['feedback_conflict_code'],
                'feedback_conflict_reason' => $ctx['feedback_conflict_reason'],
                'can_submit_report' => $ctx['can_submit_report'],
                'report_conflict_code' => $ctx['report_conflict_code'],
                'report_conflict_reason' => $ctx['report_conflict_reason'],
                'indicators' => ClassificationIndicatorResource::collection($ctx['indicators']),
                'recent_reviews' => CommunityRatingResource::collection($ctx['recent_reviews']),
            ],
        ]);
    }

    /**
     * Submit structured Community Content Feedback regarding IGRS indicators on a publicly released game (RULE-01, RULE-06).
     *
     * @response array{message: string, data: ContentFeedbackResource}
     */
    public function storeFeedback(StoreContentFeedbackRequest $request, string $slug): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $feedback = $this->feedbackService->submitContentFeedback($slug, $user, $request->validated());

        return response()->json([
            'message' => 'Content feedback submitted successfully.',
            'data' => new ContentFeedbackResource($feedback),
        ], Response::HTTP_CREATED);
    }

    /**
     * Submit a moderation report targeting a publicly released game or an active community review.
     *
     * @response array{message: string, data: CommunityReportResource}
     */
    public function storeReport(StoreCommunityReportRequest $request, string $slug): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $report = $this->feedbackService->submitCommunityReport($slug, $user, $request->validated());

        return response()->json([
            'message' => 'Moderation report submitted successfully.',
            'data' => new CommunityReportResource($report),
        ], Response::HTTP_CREATED);
    }
}
