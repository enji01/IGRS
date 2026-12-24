<?php

namespace App\Http\Controllers\Api\V1\Evaluator;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Community\EvaluatorFeedbackIndexRequest;
use App\Http\Requests\Api\V1\Community\UpdateContentFeedbackStatusRequest;
use App\Http\Resources\Api\V1\ContentFeedbackResource;
use App\Models\User;
use App\Services\CommunityFeedbackService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * @tags Evaluator Review Workbench
 */
class EvaluatorFeedbackController extends Controller
{
    public function __construct(
        private readonly CommunityFeedbackService $feedbackService,
    ) {}

    /**
     * List community content feedbacks eligible for review by the authenticated Evaluator (RULE-06 COI filtered).
     */
    public function index(EvaluatorFeedbackIndexRequest $request): AnonymousResourceCollection
    {
        /** @var User $user */
        $user = $request->user();

        return ContentFeedbackResource::collection(
            $this->feedbackService->listEvaluatorFeedbacks($user, $request->validated()),
        );
    }

    /**
     * Review, action, or dismiss a community content feedback entry with audit logging and reporter notification.
     *
     * @response array{message: string, data: ContentFeedbackResource}
     */
    public function update(UpdateContentFeedbackStatusRequest $request, int $contentFeedback): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $feedback = $this->feedbackService->updateEvaluatorFeedbackStatus(
            $contentFeedback,
            $user,
            $request->validated(),
        );

        return response()->json([
            'message' => 'Content feedback status updated successfully.',
            'data' => new ContentFeedbackResource($feedback),
        ]);
    }
}
