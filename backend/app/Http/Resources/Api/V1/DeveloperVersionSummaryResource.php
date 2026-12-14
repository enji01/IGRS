<?php

namespace App\Http\Resources\Api\V1;

use App\Models\GameVersion;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin GameVersion
 */
class DeveloperVersionSummaryResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'game_id' => $this->game_id,
            'version_number' => $this->version_number,
            'update_type' => $this->update_type->value,
            'changelog' => $this->changelog,
            'is_published_version' => (bool) $this->is_published_version,
            'published_at' => $this->published_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'submissions' => DeveloperVersionSubmissionResource::collection($this->whenLoaded('submissions')),
        ];
    }
}
