<?php

namespace App\Http\Resources\Api\V1;

use App\Enums\CommunityReportTargetType;
use App\Models\CommunityRating;
use App\Models\CommunityReport;
use App\Models\Game;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin CommunityReport
 */
class CommunityReportResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $isRatingTarget = $this->target_type === CommunityReportTargetType::CommunityRating;

        /** @var 'none'|'warning_issued'|'review_removed'|null $actionTaken */
        $actionTaken = $this->action_taken;

        return [
            'id' => $this->id,
            'target_type' => $this->target_type->value,
            'target_id' => (int) $this->target_id,
            'reason_category' => $this->reason_category->value,
            'description' => $this->description,
            'status' => $this->status->value,
            'action_taken' => $actionTaken,
            'resolution_notes' => $this->resolution_notes,
            'resolved_at' => $this->resolved_at?->toIso8601String(),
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
            'reporter' => $this->whenLoaded('reporter', fn (): ?array => $this->formatActor($this->reporter)),
            'resolver' => $this->whenLoaded('resolver', fn (): ?array => $this->formatActor($this->resolver)),
            'reported_rating' => $isRatingTarget && $this->relationLoaded('reportedRating')
                ? ($this->reportedRating instanceof CommunityRating
                    ? new CommunityRatingResource($this->reportedRating)
                    : null)
                : null,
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
