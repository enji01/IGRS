<?php

namespace App\Http\Resources\Api\V1;

use App\Models\DeveloperProfile;
use App\Models\Game;
use App\Models\GameAsset;
use App\Models\GameVersion;
use App\Models\Submission;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Public catalog card representation containing strictly non-sensitive published metadata.
 *
 * @mixin Game
 */
class PublicGameCardResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $publishedVersion = $this->resolvePublishedVersion();
        $coverAsset = $this->resolvePublishedCover($publishedVersion);

        $studio = null;
        if ($this->relationLoaded('developerProfile') && $this->developerProfile instanceof DeveloperProfile) {
            $studio = [
                'id' => $this->developerProfile->id,
                'studio_name' => $this->developerProfile->studio_name,
                'country' => $this->developerProfile->country,
            ];
        }

        return [
            'id' => $this->id,
            'title' => $this->title,
            'slug' => $this->slug,
            'description' => $this->description,
            'publisher_name' => $this->publisher_name,
            'game_mode' => $this->game_mode,
            'primary_language' => $this->primary_language,
            'release_status' => $this->release_status->value,
            'release_date' => $this->release_date?->toDateString(),
            'studio' => $studio,
            'official_age_category' => $this->whenLoaded(
                'officialAgeCategory',
                fn (): ?ClassificationCategoryResource => $this->officialAgeCategory !== null
                    ? new ClassificationCategoryResource($this->officialAgeCategory)
                    : null,
            ),
            'published_version' => $publishedVersion instanceof GameVersion
                ? [
                    'id' => $publishedVersion->id,
                    'version_number' => $publishedVersion->version_number,
                    'published_at' => $publishedVersion->published_at?->toIso8601String(),
                ]
                : null,
            'genres' => $this->relationLoaded('genres')
                ? GenreResource::collection($this->genres)
                : [],
            'platforms' => $this->relationLoaded('platforms')
                ? PlatformResource::collection($this->platforms)
                : [],
            'cover_asset_id' => $coverAsset?->id,
            'cover_url' => $coverAsset instanceof GameAsset
                ? url("/api/v1/public/assets/{$coverAsset->id}")
                : null,
        ];
    }

    private function resolvePublishedVersion(): ?GameVersion
    {
        if (! $this->relationLoaded('versions')) {
            return null;
        }

        $version = $this->versions->first();

        return $version instanceof GameVersion ? $version : null;
    }

    private function resolvePublishedCover(?GameVersion $publishedVersion): ?GameAsset
    {
        if (! $publishedVersion instanceof GameVersion || ! $publishedVersion->relationLoaded('submissions')) {
            return null;
        }

        $approvedSubmission = $publishedVersion->submissions->first();
        if (! $approvedSubmission instanceof Submission || ! $approvedSubmission->relationLoaded('assets')) {
            return null;
        }

        $asset = $approvedSubmission->assets->first();

        return $asset instanceof GameAsset ? $asset : null;
    }
}
