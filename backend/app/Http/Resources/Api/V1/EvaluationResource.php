<?php

namespace App\Http\Resources\Api\V1;

use App\Models\Evaluation;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Evaluation
 */
class EvaluationResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'submission_id' => $this->submission_id,
            'evaluator_id' => $this->evaluator_id,
            'evaluator' => $this->whenLoaded('evaluator', function (): ?array {
                if ($this->evaluator === null) {
                    return null;
                }

                return [
                    'id' => $this->evaluator->id,
                    'full_name' => $this->evaluator->full_name,
                    'username' => $this->evaluator->username,
                ];
            }),
            'recommended_category_id' => $this->recommended_category_id,
            'recommended_category' => $this->whenLoaded(
                'recommendedCategory',
                fn (): ?ClassificationCategoryResource => $this->recommendedCategory !== null
                    ? new ClassificationCategoryResource($this->recommendedCategory)
                    : null,
            ),
            'assessment_summary' => $this->assessment_summary,
            'started_at' => $this->started_at?->toIso8601String(),
            'completed_at' => $this->completed_at?->toIso8601String(),
            'details' => EvaluationDetailResource::collection($this->whenLoaded('details')),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
