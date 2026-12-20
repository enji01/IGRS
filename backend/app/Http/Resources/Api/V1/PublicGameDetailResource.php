<?php

namespace App\Http\Resources\Api\V1;

use App\Enums\AssetType;
use App\Models\DeveloperProfile;
use App\Models\Evaluation;
use App\Models\EvaluationDetail;
use App\Models\Game;
use App\Models\GameAsset;
use App\Models\GameVersion;
use App\Models\Submission;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Collection;

/**
 * Full public game detail strictly separating Official IGRS Classification from Community Rating (RULE-01, RULE-03).
 *
 * @mixin Game
 */
class PublicGameDetailResource extends JsonResource
{
    public bool $preserveKeys = true;

    /**
     * @param  array{
     *     total_ratings: int,
     *     overall_average: ?float,
     *     aspects: array{gameplay: ?float, visuals: ?float, audio: ?float, story: ?float, value: ?float},
     *     distribution: array<string, int>
     * }  $communityRatingSummary
     */
    public function __construct(
        Game $resource,
        private readonly array $communityRatingSummary,
    ) {
        parent::__construct($resource);
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $approvedVersions = $this->resolveApprovedVersions();
        $publishedVersion = $approvedVersions->first(
            fn (GameVersion $v): bool => (bool) $v->is_published_version,
        ) ?? $approvedVersions->first();

        $publishedSubmission = $publishedVersion instanceof GameVersion
            ? $this->resolveApprovedSubmission($publishedVersion)
            : null;

        $assets = ($publishedSubmission instanceof Submission && $publishedSubmission->relationLoaded('assets'))
            ? $publishedSubmission->assets
            : collect();

        $coverAsset = $assets->first(fn (GameAsset $a): bool => $a->asset_type === AssetType::Cover);
        $screenshots = $assets
            ->filter(fn (GameAsset $a): bool => $a->asset_type === AssetType::Screenshot)
            ->values()
            ->map(fn (GameAsset $a): array => [
                'id' => $a->id,
                'original_filename' => $a->original_filename,
                'sort_order' => (int) $a->sort_order,
                'image_url' => url("/api/v1/public/assets/{$a->id}"),
            ])
            ->all();

        $officialContentIndicators = [];
        if (
            $publishedSubmission instanceof Submission
            && $publishedSubmission->relationLoaded('evaluation')
            && $publishedSubmission->evaluation instanceof Evaluation
            && $publishedSubmission->evaluation->relationLoaded('details')
        ) {
            $officialContentIndicators = $publishedSubmission->evaluation->details
                ->filter(fn (EvaluationDetail $d): bool => (bool) $d->is_present && $d->relationLoaded('indicator') && $d->indicator !== null)
                ->sortBy(fn (EvaluationDetail $d): int => (int) ($d->indicator->sort_order ?? 0))
                ->values()
                ->map(fn (EvaluationDetail $d): array => [
                    'indicator' => [
                        'id' => $d->indicator->id,
                        'code' => $d->indicator->code,
                        'name' => $d->indicator->name,
                        'description' => $d->indicator->description,
                    ],
                    'severity' => $d->severity->value,
                ])
                ->all();
        }

        $studio = null;
        if ($this->relationLoaded('developerProfile') && $this->developerProfile instanceof DeveloperProfile) {
            $studio = [
                'id' => $this->developerProfile->id,
                'studio_name' => $this->developerProfile->studio_name,
                'country' => $this->developerProfile->country,
            ];
        }

        /** @var array{total_ratings: int, overall_average: ?float, aspects: array{gameplay: ?float, visuals: ?float, audio: ?float, story: ?float, value: ?float}, distribution: array<string, int>} $summary */
        $summary = $this->communityRatingSummary;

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
                    'update_type' => $publishedVersion->update_type->value,
                    'changelog' => $publishedVersion->changelog,
                    'published_at' => $publishedVersion->published_at?->toIso8601String(),
                ]
                : null,
            'version_history' => $approvedVersions
                ->map(fn (GameVersion $v): array => [
                    'id' => $v->id,
                    'version_number' => $v->version_number,
                    'update_type' => $v->update_type->value,
                    'changelog' => $v->changelog,
                    'is_published_version' => (bool) $v->is_published_version,
                    'published_at' => $v->published_at?->toIso8601String(),
                ])
                ->values()
                ->all(),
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
            'screenshots' => $screenshots,
            'official_content_indicators' => $officialContentIndicators,
            'community_rating_summary' => $summary,
        ];
    }

    /**
     * @return Collection<int, GameVersion>
     */
    private function resolveApprovedVersions()
    {
        if (! $this->relationLoaded('versions')) {
            return collect();
        }

        return $this->versions->filter(
            fn (GameVersion $v): bool => $this->resolveApprovedSubmission($v) instanceof Submission,
        );
    }

    private function resolveApprovedSubmission(GameVersion $version): ?Submission
    {
        if (! $version->relationLoaded('submissions')) {
            return null;
        }

        $sub = $version->submissions->first();

        return $sub instanceof Submission ? $sub : null;
    }
}
