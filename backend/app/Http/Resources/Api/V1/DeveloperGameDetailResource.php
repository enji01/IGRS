<?php

namespace App\Http\Resources\Api\V1;

use App\Models\Game;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Full game detail view for Developer Studio version and release visibility management.
 *
 * @mixin Game
 */
class DeveloperGameDetailResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'developer_profile_id' => $this->developer_profile_id,
            'title' => $this->title,
            'slug' => $this->slug,
            'description' => $this->description,
            'publisher_name' => $this->publisher_name,
            'game_mode' => $this->game_mode,
            'primary_language' => $this->primary_language,
            'release_status' => $this->release_status->value,
            'release_date' => $this->release_date?->toDateString(),
            'official_age_category' => $this->whenLoaded(
                'officialAgeCategory',
                fn (): ?ClassificationCategoryResource => $this->officialAgeCategory !== null
                    ? new ClassificationCategoryResource($this->officialAgeCategory)
                    : null,
            ),
            'genres' => GenreResource::collection($this->whenLoaded('genres')),
            'platforms' => PlatformResource::collection($this->whenLoaded('platforms')),
            'versions' => DeveloperVersionSummaryResource::collection($this->whenLoaded('versions')),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
