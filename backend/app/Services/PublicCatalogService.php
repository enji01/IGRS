<?php

namespace App\Services;

use App\Enums\AssetType;
use App\Enums\DeveloperVerificationStatus;
use App\Enums\GameReleaseStatus;
use App\Enums\SubmissionStatus;
use App\Models\ClassificationCategory;
use App\Models\ClassificationIndicator;
use App\Models\DeveloperProfile;
use App\Models\Game;
use App\Models\GameAsset;
use App\Models\Genre;
use App\Models\Platform;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

/**
 * Provides strictly scoped public game catalog queries, IGRS rating guides, and anti-oracle public image lookup.
 */
class PublicCatalogService
{
    /**
     * Enforce RULE-03 visibility boundaries across all public catalog queries and statistics.
     *
     * @param  Builder<Game>  $query
     * @return Builder<Game>
     */
    public function applyPublicVisibilityScope(Builder $query): Builder
    {
        return $query
            ->where('games.release_status', GameReleaseStatus::Released->value)
            ->whereNotNull('games.official_age_category_id')
            ->whereHas('officialAgeCategory', function (Builder $categoryQuery): void {
                $categoryQuery->where('is_active', true);
            })
            ->whereHas('developerProfile', function (Builder $studioQuery): void {
                $studioQuery->where('verification_status', DeveloperVerificationStatus::Verified);
            })
            ->whereHas('versions', function (Builder $versionQuery): void {
                $versionQuery
                    ->where('is_published_version', true)
                    ->whereHas('submissions', function (Builder $submissionQuery): void {
                        $submissionQuery->where('status', SubmissionStatus::Approved);
                    });
            });
    }

    /**
     * @param  array{
     *     search?: ?string,
     *     age_category?: ?array<int, string>,
     *     genre?: ?array<int, string>,
     *     platform?: ?array<int, string>,
     *     game_mode?: ?string,
     *     language?: ?string,
     *     sort?: ?string,
     *     per_page?: int|string|null
     * }  $filters
     * @return array{
     *     paginator: LengthAwarePaginator<int, Game>,
     *     taxonomies: array{
     *         age_categories: Collection<int, ClassificationCategory>,
     *         genres: Collection<int, Genre>,
     *         platforms: Collection<int, Platform>
     *     }
     * }
     */
    public function listGames(array $filters): array
    {
        $query = $this->applyPublicVisibilityScope(Game::query())
            ->with([
                'officialAgeCategory:id,code,name,min_age,description,sort_order',
                'developerProfile:id,studio_name,country',
                'genres:id,slug,name',
                'platforms:id,slug,name',
                'versions' => function ($versionQuery): void {
                    $versionQuery
                        ->where('is_published_version', true)
                        ->whereHas('submissions', function (Builder $subQuery): void {
                            $subQuery->where('status', SubmissionStatus::Approved);
                        })
                        ->orderByDesc('published_at')
                        ->orderByDesc('id')
                        ->with([
                            'submissions' => function ($submissionQuery): void {
                                $submissionQuery
                                    ->where('status', SubmissionStatus::Approved)
                                    ->orderByDesc('id')
                                    ->with([
                                        'assets' => function ($assetQuery): void {
                                            $assetQuery
                                                ->where('asset_type', AssetType::Cover)
                                                ->where('mime_type', 'like', 'image/%')
                                                ->orderBy('sort_order')
                                                ->orderBy('id');
                                        },
                                    ]);
                            },
                        ]);
                },
            ]);

        $search = isset($filters['search']) ? trim((string) $filters['search']) : '';
        if ($search !== '') {
            $escaped = $this->escapeLike($search);
            $pattern = "%{$escaped}%";
            $query->where(function (Builder $subQuery) use ($pattern): void {
                $subQuery
                    ->where('games.title', 'like', $pattern)
                    ->orWhere('games.publisher_name', 'like', $pattern)
                    ->orWhere('games.description', 'like', $pattern)
                    ->orWhereHas('developerProfile', function (Builder $studioQuery) use ($pattern): void {
                        $studioQuery->where('studio_name', 'like', $pattern);
                    });
            });
        }

        if (! empty($filters['age_category']) && is_array($filters['age_category'])) {
            $codes = array_values($filters['age_category']);
            $query->whereHas('officialAgeCategory', function (Builder $categoryQuery) use ($codes): void {
                $categoryQuery->whereIn('code', $codes);
            });
        }

        if (! empty($filters['genre']) && is_array($filters['genre'])) {
            $slugs = array_values($filters['genre']);
            $query->whereHas('genres', function (Builder $genreQuery) use ($slugs): void {
                $genreQuery->whereIn('genres.slug', $slugs);
            });
        }

        if (! empty($filters['platform']) && is_array($filters['platform'])) {
            $slugs = array_values($filters['platform']);
            $query->whereHas('platforms', function (Builder $platformQuery) use ($slugs): void {
                $platformQuery->whereIn('platforms.slug', $slugs);
            });
        }

        if (! empty($filters['game_mode'])) {
            $query->where('games.game_mode', (string) $filters['game_mode']);
        }

        if (! empty($filters['language'])) {
            $normalizedLanguage = Str::lower(trim((string) $filters['language']));
            $query->whereRaw('LOWER(games.primary_language) = ?', [$normalizedLanguage]);
        }

        $sort = (string) ($filters['sort'] ?? 'latest');
        match ($sort) {
            'oldest' => $query
                ->orderByRaw('COALESCE(games.release_date, DATE(games.created_at)) ASC')
                ->orderBy('games.created_at')
                ->orderBy('games.id'),
            'title_asc' => $query
                ->orderBy('games.title')
                ->orderBy('games.id'),
            'title_desc' => $query
                ->orderByDesc('games.title')
                ->orderByDesc('games.id'),
            'min_age_asc' => $query
                ->orderBy(
                    ClassificationCategory::query()
                        ->select('min_age')
                        ->whereColumn('classification_categories.id', 'games.official_age_category_id')
                        ->limit(1),
                )
                ->orderBy('games.id'),
            default => $query
                ->orderByRaw('COALESCE(games.release_date, DATE(games.created_at)) DESC')
                ->orderByDesc('games.created_at')
                ->orderByDesc('games.id'),
        };

        $perPage = min(30, max(1, (int) ($filters['per_page'] ?? 12)));

        /** @var LengthAwarePaginator<int, Game> $paginator */
        $paginator = $query->paginate($perPage);

        $categories = ClassificationCategory::query()
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->get();

        $genres = Genre::query()
            ->orderBy('name')
            ->get();

        $platforms = Platform::query()
            ->orderBy('name')
            ->get();

        return [
            'paginator' => $paginator,
            'taxonomies' => [
                'age_categories' => $categories,
                'genres' => $genres,
                'platforms' => $platforms,
            ],
        ];
    }

    /**
     * @return array{
     *     categories: Collection<int, ClassificationCategory>,
     *     indicators: Collection<int, ClassificationIndicator>,
     *     disclaimer: array{is_simulation: bool, title: string, body: string},
     *     stats: array{released_games_count: int, verified_studios_count: int, categories_count: int}
     * }
     */
    public function ratingGuide(): array
    {
        $categories = ClassificationCategory::query()
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->get();

        $indicators = ClassificationIndicator::query()
            ->where('is_active', true)
            ->with('defaultMinAgeCategory')
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        $releasedGamesCount = $this->applyPublicVisibilityScope(Game::query())->count();
        $verifiedStudiosCount = DeveloperProfile::query()
            ->where('verification_status', DeveloperVerificationStatus::Verified)
            ->count();

        return [
            'categories' => $categories,
            'indicators' => $indicators,
            'disclaimer' => [
                'is_simulation' => true,
                'title' => 'Simulasi Sistem Pendukung Klasifikasi Usia Game Indonesia',
                'body' => 'Platform IGRS ini merupakan simulasi edukatif berbasis Permenkominfo No. 2 Tahun 2024 dan bukan penetapan klasifikasi hukum resmi pemerintah.',
            ],
            'stats' => [
                'released_games_count' => $releasedGamesCount,
                'verified_studios_count' => $verifiedStudiosCount,
                'categories_count' => $categories->count(),
            ],
        ];
    }

    /**
     * Resolve a single public released and classified game by slug without exposing unreleased or pending version data (RULE-03).
     */
    public function findVisiblePublicGameBySlugOrFail(string $slug): Game
    {
        $game = $this->applyPublicVisibilityScope(Game::query())
            ->where('games.slug', $slug)
            ->with([
                'officialAgeCategory:id,code,name,min_age,description,sort_order',
                'developerProfile:id,user_id,studio_name,country',
                'genres:id,slug,name',
                'platforms:id,slug,name',
                'versions' => function ($versionQuery): void {
                    $versionQuery
                        ->whereHas('submissions', function (Builder $subQuery): void {
                            $subQuery->where('status', SubmissionStatus::Approved);
                        })
                        ->orderByDesc('is_published_version')
                        ->orderByDesc('published_at')
                        ->orderByDesc('id')
                        ->with([
                            'submissions' => function ($submissionQuery): void {
                                $submissionQuery
                                    ->where('status', SubmissionStatus::Approved)
                                    ->orderByDesc('id')
                                    ->with([
                                        'assets' => function ($assetQuery): void {
                                            $assetQuery
                                                ->whereIn('asset_type', [
                                                    AssetType::Cover->value,
                                                    AssetType::Screenshot->value,
                                                ])
                                                ->where('mime_type', 'like', 'image/%')
                                                ->orderBy('sort_order')
                                                ->orderBy('id');
                                        },
                                        'evaluation.details' => function ($detailQuery): void {
                                            $detailQuery
                                                ->where('is_present', true)
                                                ->with('indicator:id,code,name,description,sort_order');
                                        },
                                    ]);
                            },
                        ]);
                },
            ])
            ->first();

        if (! $game instanceof Game) {
            throw new HttpResponseException(response()->json([
                'message' => 'Public game not found.',
                'code' => 'PUBLIC_GAME_NOT_FOUND',
            ], Response::HTTP_NOT_FOUND));
        }

        return $game;
    }

    /**
     * Resolve a public released game cover/screenshot asset using an identical anti-oracle 404 for any non-public record.
     */
    public function resolvePublicAssetOrFail(int $assetId): GameAsset
    {
        $asset = GameAsset::query()
            ->whereKey($assetId)
            ->whereIn('asset_type', [
                AssetType::Cover->value,
                AssetType::Screenshot->value,
            ])
            ->where('mime_type', 'like', 'image/%')
            ->whereHas('submission', function (Builder $submissionQuery): void {
                $submissionQuery
                    ->where('status', SubmissionStatus::Approved)
                    ->whereHas('gameVersion', function (Builder $versionQuery): void {
                        $versionQuery
                            ->where('is_published_version', true)
                            ->whereHas('game', function (Builder $gameQuery): void {
                                $this->applyPublicVisibilityScope($gameQuery);
                            });
                    });
            })
            ->first();

        if (! $asset instanceof GameAsset) {
            throw new HttpResponseException(response()->json([
                'message' => 'Public asset not found.',
                'code' => 'PUBLIC_ASSET_NOT_FOUND',
            ], Response::HTTP_NOT_FOUND));
        }

        return $asset;
    }

    private function escapeLike(string $value): string
    {
        return str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $value);
    }
}
