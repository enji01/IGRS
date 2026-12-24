<?php

namespace App\Http\Resources\Api\V1;

use App\Models\ClassificationIndicator;
use App\Models\ContentFeedback;
use App\Models\Game;
use App\Models\GameVersion;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin ContentFeedback
 */
class ContentFeedbackResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'feedback_type' => $this->feedback_type->value,
            'suggested_severity' => $this->suggested_severity?->value,
            'description' => $this->description,
            'evidence_note' => $this->evidence_note,
            'status' => $this->status->value,
            'resolution_notes' => $this->resolution_notes,
            'reviewed_at' => $this->reviewed_at?->toIso8601String(),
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
            'game_version' => $this->whenLoaded('gameVersion', fn (): ?array => $this->gameVersion instanceof GameVersion
                ? [
                    'id' => $this->gameVersion->id,
                    'version_number' => $this->gameVersion->version_number,
                ]
                : null),
            'indicator' => $this->whenLoaded(
                'indicator',
                fn (): ?ClassificationIndicatorResource => $this->indicator instanceof ClassificationIndicator
                    ? new ClassificationIndicatorResource($this->indicator)
                    : null,
            ),
            'reporter' => $this->whenLoaded('user', fn (): ?array => $this->formatActor($this->user)),
            'reviewer' => $this->whenLoaded('reviewer', fn (): ?array => $this->formatActor($this->reviewer)),
        ];
    }

    /**
     * @return ?array{id: int, full_name: string, username: string}
     */
    private function formatActor(?User $actor): ?array
    {
        if (! $actor instanceof User) {
            return null;
        }

        return [
            'id' => $actor->id,
            'full_name' => $actor->full_name,
            'username' => $actor->username,
        ];
    }
}
