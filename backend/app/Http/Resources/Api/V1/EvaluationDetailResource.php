<?php

namespace App\Http\Resources\Api\V1;

use App\Models\EvaluationDetail;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin EvaluationDetail
 */
class EvaluationDetailResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'indicator_id' => $this->indicator_id,
            'is_present' => (bool) $this->is_present,
            'severity' => $this->severity->value,
            'evaluator_notes' => $this->evaluator_notes,
            'indicator' => $this->whenLoaded(
                'indicator',
                fn (): ?ClassificationIndicatorResource => $this->indicator !== null
                    ? new ClassificationIndicatorResource($this->indicator)
                    : null,
            ),
        ];
    }
}
