<?php

namespace App\Http\Resources\Api\V1;

use App\Models\Submission;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Submission
 */
class SubmissionResource extends JsonResource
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
            'submitted_by' => $this->submitted_by,
            'attempt_number' => $this->attempt_number,
            'status' => $this->status->value,
            'submitted_at' => $this->submitted_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'game_version' => $this->whenLoaded(
                'gameVersion',
                fn (): ?GameVersionResource => $this->gameVersion !== null
                    ? new GameVersionResource($this->gameVersion)
                    : null,
            ),
            'assets' => GameAssetResource::collection($this->whenLoaded('assets')),
            'content_declaration' => $this->whenLoaded(
                'contentDeclaration',
                fn (): ?ContentDeclarationResource => $this->contentDeclaration !== null
                    ? new ContentDeclarationResource($this->contentDeclaration)
                    : null,
            ),
            'ai_result' => $this->whenLoaded(
                'aiResult',
                fn (): ?AiResultResource => $this->aiResult !== null
                    ? new AiResultResource($this->aiResult)
                    : null,
            ),
            'evaluation' => $this->whenLoaded(
                'evaluation',
                fn (): ?EvaluationResource => $this->evaluation !== null
                    ? new EvaluationResource($this->evaluation)
                    : null,
            ),
        ];
    }
}
