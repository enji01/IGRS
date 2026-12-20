<?php

namespace App\Http\Resources\Api\V1;

use App\Models\CommunityRating;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Public-safe community rating and written review payload without PII (RULE-01, RULE-06).
 *
 * @mixin CommunityRating
 */
class CommunityRatingResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $reviewer = null;
        if ($this->relationLoaded('user') && $this->user instanceof User) {
            $reviewer = [
                'id' => $this->user->id,
                'full_name' => $this->user->full_name,
                'username' => $this->user->username,
                'profile_picture' => $this->sanitizeAvatarUrl($this->user->profile_picture),
            ];
        }

        return [
            'id' => $this->id,
            'game_id' => $this->game_id,
            'gameplay_rating' => (int) $this->gameplay_rating,
            'visuals_rating' => (int) $this->visuals_rating,
            'audio_rating' => (int) $this->audio_rating,
            'story_rating' => (int) $this->story_rating,
            'value_rating' => (int) $this->value_rating,
            'overall_rating' => round((float) $this->overall_rating, 2),
            'review_title' => $this->review_title,
            'review_body' => $this->review_body,
            'reviewer' => $reviewer,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }

    private function sanitizeAvatarUrl(?string $rawUrl): ?string
    {
        if (! is_string($rawUrl)) {
            return null;
        }

        $trimmed = trim($rawUrl);
        if ($trimmed === '' || filter_var($trimmed, FILTER_VALIDATE_URL) === false) {
            return null;
        }

        $scheme = strtolower((string) parse_url($trimmed, PHP_URL_SCHEME));

        return in_array($scheme, ['http', 'https'], true) ? $trimmed : null;
    }
}
