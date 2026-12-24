<?php

namespace App\Http\Resources\Api\V1;

use App\Models\CommunityRating;
use App\Models\Game;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Community rating summary item scoped for the authenticated user's /dashboard activity feed.
 *
 * @mixin CommunityRating
 */
class PlayerActivityRatingResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'gameplay_rating' => (int) $this->gameplay_rating,
            'visuals_rating' => (int) $this->visuals_rating,
            'audio_rating' => (int) $this->audio_rating,
            'story_rating' => (int) $this->story_rating,
            'value_rating' => (int) $this->value_rating,
            'overall_rating' => (float) $this->overall_rating,
            'review_title' => $this->review_title,
            'review_body' => $this->review_body,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'game' => $this->whenLoaded('game', fn (): ?array => $this->game instanceof Game
                ? [
                    'id' => $this->game->id,
                    'title' => $this->game->title,
                    'slug' => $this->game->slug,
                    'release_status' => $this->game->release_status->value,
                ]
                : null),
        ];
    }
}
