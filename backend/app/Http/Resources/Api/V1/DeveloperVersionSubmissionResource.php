<?php

namespace App\Http\Resources\Api\V1;

use App\Models\Submission;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Lightweight submission summary for developer version history without circular references.
 *
 * @mixin Submission
 */
class DeveloperVersionSubmissionResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'game_version_id' => $this->game_version_id,
            'parent_submission_id' => $this->parent_submission_id,
            'attempt_number' => $this->attempt_number,
            'status' => $this->status->value,
            'assets_count' => (int) ($this->assets_count ?? 0),
            'submitted_at' => $this->submitted_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'ai_result' => $this->whenLoaded(
                'aiResult',
                fn (): ?AiResultResource => $this->aiResult !== null ? new AiResultResource($this->aiResult) : null,
            ),
            'assigned_evaluator' => $this->whenLoaded(
                'evaluation',
                fn (): ?array => $this->evaluation?->evaluator !== null
                    ? [
                        'id' => $this->evaluation->evaluator->id,
                        'full_name' => $this->evaluation->evaluator->full_name,
                        'username' => $this->evaluation->evaluator->username,
                    ]
                    : null,
            ),
            'rating_decisions' => $this->whenLoaded(
                'ratingDecisions',
                fn (): array => $this->ratingDecisions
                    ->map(fn ($decision): array => [
                        'id' => $decision->id,
                        'decision' => $decision->decision,
                        'decision_reason' => $decision->decision_reason,
                        'ai_agreed' => $decision->ai_agreed,
                        'decided_at' => $decision->decided_at?->toIso8601String(),
                        'age_category' => $decision->ageCategory !== null
                            ? (new ClassificationCategoryResource($decision->ageCategory))->toArray($request)
                            : null,
                        'decider' => $decision->decider !== null
                            ? [
                                'id' => $decision->decider->id,
                                'full_name' => $decision->decider->full_name,
                                'username' => $decision->decider->username,
                            ]
                            : null,
                    ])
                    ->values()
                    ->all(),
            ),
        ];
    }
}
