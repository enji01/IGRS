<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\SubmissionAiStatusResource;
use App\Http\Resources\Api\V1\SubmissionResource;
use App\Jobs\AnalyzeSubmissionJob;
use App\Models\AiJobLog;
use App\Models\Submission;
use App\Services\AiPreRatingService;
use Illuminate\Http\Request;

class AiResultController extends Controller
{
    public function __construct(private readonly AiPreRatingService $aiPreRatingService) {}

    /**
     * Inspect internal AI pre-rating recommendation and latest async worker job status.
     */
    public function show(Request $request, Submission $submission): SubmissionAiStatusResource
    {
        $submission->loadMissing(['aiResult']);

        $latestJob = AiJobLog::query()
            ->where('submission_id', $submission->id)
            ->orderByDesc('id')
            ->first();

        return new SubmissionAiStatusResource($submission, $latestJob);
    }

    /**
     * Trigger bounded manual AI retry from ai_unavailable status (Evaluator / Admin only).
     */
    public function retry(Request $request, Submission $submission): SubmissionResource
    {
        $updated = $this->aiPreRatingService->triggerManualRetry($request->user(), $submission);

        AnalyzeSubmissionJob::dispatch($updated->id)->afterCommit();

        $updated->load([
            'gameVersion.game.genres' => fn ($q) => $q->orderBy('name'),
            'gameVersion.game.platforms' => fn ($q) => $q->orderBy('name'),
            'assets' => fn ($q) => $q->orderBy('sort_order')->orderBy('id'),
            'contentDeclaration.details.indicator.defaultMinAgeCategory',
            'aiResult',
        ]);

        return new SubmissionResource($updated);
    }
}
