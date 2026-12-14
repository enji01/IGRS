<?php

namespace App\Http\Resources\Api\V1;

use App\Models\DeclarationDetail;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin DeclarationDetail
 */
class DeclarationDetailResource extends JsonResource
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
            'developer_notes' => $this->developer_notes,
            'indicator' => $this->whenLoaded(
                'indicator',
                fn (): ?ClassificationIndicatorResource => $this->indicator !== null
                    ? new ClassificationIndicatorResource($this->indicator)
                    : null,
            ),
        ];
    }
}
