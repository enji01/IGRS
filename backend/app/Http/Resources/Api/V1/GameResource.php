<?php

namespace App\Http\Resources\Api\V1;

use App\Models\Game;
use App\Models\GameVersion;
use App\Models\Submission;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Game
 */
class GameResource extends JsonResource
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
            'developer_profile' => $this->whenLoaded(
                'developerProfile',
                fn (): ?EvaluatorStudioSummaryResource => $this->developerProfile !== null
                    ? new EvaluatorStudioSummaryResource($this->developerProfile)
                    : null,
            ),
            'genres' => GenreResource::collection($this->whenLoaded('genres')),
            'platforms' => PlatformResource::collection($this->whenLoaded('platforms')),
            'latest_submission' => $this->when($this->relationLoaded('versions'), function (): ?array {
                $latestVersion = $this->versions->first();
                if (! $latestVersion instanceof GameVersion || ! $latestVersion->relationLoaded('submissions')) {
                    return null;
                }

                $latestSubmission = $latestVersion->submissions->first();
                if (! $latestSubmission instanceof Submission) {
                    return null;
                }

                return [
                    'id' => $latestSubmission->id,
                    'game_version_id' => $latestSubmission->game_version_id,
                    'version_number' => $latestVersion->version_number,
                    'attempt_number' => $latestSubmission->attempt_number,
                    'status' => $latestSubmission->status->value,
                    'assets_count' => (int) ($latestSubmission->assets_count ?? 0),
                    'submitted_at' => $latestSubmission->submitted_at?->toIso8601String(),
                    'created_at' => $latestSubmission->created_at?->toIso8601String(),
                    'updated_at' => $latestSubmission->updated_at?->toIso8601String(),
                ];
            }),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
