<?php

namespace App\Http\Controllers\Api\V1\Evaluator;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Evaluator\ListEvaluatorQueueRequest;
use App\Http\Requests\Api\V1\Evaluator\SaveAssessmentRequest;
use App\Http\Requests\Api\V1\Evaluator\StoreDecisionRequest;
use App\Http\Resources\Api\V1\ClassificationCategoryResource;
use App\Http\Resources\Api\V1\ClassificationIndicatorResource;
use App\Http\Resources\Api\V1\EvaluationResource;
use App\Http\Resources\Api\V1\EvaluatorQueueItemResource;
use App\Http\Resources\Api\V1\RatingDecisionResource;
use App\Http\Resources\Api\V1\SubmissionResource;
use App\Models\Submission;
use App\Services\EvaluatorReviewService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

class EvaluatorReviewController extends Controller
{
    public function __construct(private readonly EvaluatorReviewService $reviewService) {}

    /**
     * List submitted games eligible for Evaluator review (FIFO ordered, excluding Draft and own studio).
     */
    public function queue(ListEvaluatorQueueRequest $request): AnonymousResourceCollection
    {
        $paginator = $this->reviewService->listQueue($request->user(), $request->validated());

        return EvaluatorQueueItemResource::collection($paginator);
    }

    /**
     * Retrieve full Split-Screen Workbench payload for a non-Draft submission.
     */
    public function show(Submission $submission): JsonResponse
    {
        $this->reviewService->assertParentNotDeleted($submission);
        Gate::authorize('viewForEvaluation', $submission);

        $bundle = $this->reviewService->getWorkbenchBundle($submission);

        return response()->json([
            'data' => [
                'submission' => new SubmissionResource($bundle['submission']),
                'evaluation' => $bundle['evaluation'] !== null
                    ? new EvaluationResource($bundle['evaluation'])
                    : null,
                'decision_history' => RatingDecisionResource::collection($bundle['decision_history']),
                'categories' => ClassificationCategoryResource::collection($bundle['categories']),
                'indicators' => ClassificationIndicatorResource::collection($bundle['indicators']),
            ],
        ]);
    }

    /**
     * Claim a Waiting-for-Review or AI-Unavailable submission and transition to Under Evaluation.
     */
    public function start(Request $request, Submission $submission): SubmissionResource
    {
        $this->reviewService->assertParentNotDeleted($submission);
        Gate::authorize('evaluate', $submission);

        $updated = $this->reviewService->startEvaluation($request->user(), $submission);

        return new SubmissionResource($updated);
    }

    /**
     * Save manual IGRS indicator assessment notes while submission is Under Evaluation.
     */
    public function upsertAssessment(SaveAssessmentRequest $request, Submission $submission): EvaluationResource
    {
        $this->reviewService->assertParentNotDeleted($submission);
        Gate::authorize('evaluate', $submission);

        $evaluation = $this->reviewService->saveAssessment(
            $request->user(),
            $submission,
            $request->validated(),
        );

        return new EvaluationResource($evaluation);
    }

    /**
     * Record an official append-only rating decision (approved, revision_required, or rejected).
     */
    public function storeDecision(StoreDecisionRequest $request, Submission $submission): JsonResponse
    {
        $this->reviewService->assertParentNotDeleted($submission);
        Gate::authorize('evaluate', $submission);

        $result = $this->reviewService->storeDecision(
            $request->user(),
            $submission,
            $request->validated(),
        );

        return response()->json([
            'data' => [
                'submission' => new SubmissionResource($result['submission']),
                'evaluation' => new EvaluationResource($result['evaluation']),
                'decision' => new RatingDecisionResource($result['decision']),
            ],
        ]);
    }
}
