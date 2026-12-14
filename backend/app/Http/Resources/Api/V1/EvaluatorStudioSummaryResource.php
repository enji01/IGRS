<?php

namespace App\Http\Resources\Api\V1;

use App\Models\DeveloperProfile;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Minimal non-PII studio summary exposed in Evaluator and audit contexts.
 *
 * @mixin DeveloperProfile
 */
class EvaluatorStudioSummaryResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'studio_name' => $this->studio_name,
            'country' => $this->country,
            'verification_status' => $this->verification_status->value,
            'deleted_at' => $this->deleted_at?->toIso8601String(),
        ];
    }
}
