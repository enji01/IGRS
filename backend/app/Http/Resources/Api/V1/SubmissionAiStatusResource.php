<?php

namespace App\Http\Resources\Api\V1;

use App\Models\AiJobLog;
use App\Models\Submission;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Submission
 */
class SubmissionAiStatusResource extends JsonResource
{
    public function __construct(
        Submission $resource,
        private readonly ?AiJobLog $latestJob = null,
    ) {
        parent::__construct($resource);
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'submission_id' => $this->id,
            'submission_status' => $this->status->value,
            'ai_result' => $this->aiResult !== null ? new AiResultResource($this->aiResult) : null,
            'latest_job' => $this->latestJob !== null ? new AiJobLogSummaryResource($this->latestJob) : null,
        ];
    }
}
