<?php

namespace App\Http\Resources\Api\V1;

use App\Models\AiResult;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin AiResult
 */
class AiResultResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'submission_id' => $this->submission_id,
            'status' => $this->status,
            'recommended_category_id' => $this->recommended_category_id,
            'recommended_age_code' => $this->recommended_age_code,
            'overall_confidence' => $this->overall_confidence,
            'ai_provider' => $this->ai_provider,
            'ai_model_version' => $this->ai_model_version,
            'uncertainty_notes' => $this->uncertainty_notes,
            'requires_human_review' => $this->requires_human_review,
            'findings' => $this->findings ?? [],
            'analyzed_at' => $this->analyzed_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
