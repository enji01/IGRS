<?php

namespace App\Http\Resources\Api\V1;

use App\Models\RatingDecision;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin RatingDecision
 */
class RatingDecisionResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'submission_id' => $this->submission_id,
            'evaluation_id' => $this->evaluation_id,
            'version_number' => $this->whenLoaded('submission', function (): ?string {
                return $this->submission?->relationLoaded('gameVersion')
                    ? $this->submission->gameVersion?->version_number
                    : null;
            }),
            'attempt_number' => $this->whenLoaded('submission', function (): ?int {
                return $this->submission?->attempt_number;
            }),
            'decided_by' => $this->decided_by,
            'decider' => $this->whenLoaded('decider', function (): ?array {
                if ($this->decider === null) {
                    return null;
                }

                return [
                    'id' => $this->decider->id,
                    'full_name' => $this->decider->full_name,
                    'username' => $this->decider->username,
                ];
            }),
            'decision' => $this->decision,
            'age_category' => $this->whenLoaded(
                'ageCategory',
                fn (): ?ClassificationCategoryResource => $this->ageCategory !== null
                    ? new ClassificationCategoryResource($this->ageCategory)
                    : null,
            ),
            'decision_reason' => $this->decision_reason,
            'ai_agreed' => $this->ai_agreed,
            'decided_at' => $this->decided_at?->toIso8601String(),
        ];
    }
}
