<?php

namespace App\Http\Resources\Api\V1;

use App\Models\ContentDeclaration;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin ContentDeclaration
 */
class ContentDeclarationResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'submission_id' => $this->submission_id,
            'declared_by' => $this->declared_by,
            'additional_notes' => $this->additional_notes,
            'confirmed_accurate' => (bool) $this->confirmed_accurate,
            'declared_at' => $this->declared_at?->toIso8601String(),
            'details' => DeclarationDetailResource::collection($this->whenLoaded('details')),
        ];
    }
}
