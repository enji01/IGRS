<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Public\PublicGamesIndexRequest;
use App\Http\Requests\Api\V1\Public\PublicReviewsIndexRequest;
use App\Http\Resources\Api\V1\ClassificationCategoryResource;
use App\Http\Resources\Api\V1\ClassificationIndicatorResource;
use App\Http\Resources\Api\V1\CommunityRatingResource;
use App\Http\Resources\Api\V1\GenreResource;
use App\Http\Resources\Api\V1\PlatformResource;
use App\Http\Resources\Api\V1\PublicGameCardResource;
use App\Http\Resources\Api\V1\PublicGameDetailResource;
use App\Services\CommunityRatingService;
use App\Services\PrivateAssetStorageService;
use App\Services\PublicCatalogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * @tags Public Showcase & Catalog
 */
class PublicCatalogController extends Controller
{
    public function __construct(
        private readonly PublicCatalogService $publicCatalogService,
        private readonly PrivateAssetStorageService $assetStorageService,
        private readonly CommunityRatingService $communityRatingService,
    ) {}

    /**
     * List publicly released and IGRS-classified games with live search, multi-filter, and pagination (RULE-03).
     */
    public function games(PublicGamesIndexRequest $request): AnonymousResourceCollection
    {
        $result = $this->publicCatalogService->listGames($request->validated());

        return PublicGameCardResource::collection($result['paginator'])
            ->additional([
                'taxonomies' => [
                    'age_categories' => ClassificationCategoryResource::collection($result['taxonomies']['age_categories']),
                    'genres' => GenreResource::collection($result['taxonomies']['genres']),
                    'platforms' => PlatformResource::collection($result['taxonomies']['platforms']),
                ],
            ]);
    }

    /**
     * Retrieve full public game detail separating Official IGRS Classification from Community Rating summary (RULE-01, RULE-03).
     */
    public function show(string $slug): JsonResponse
    {
        $game = $this->publicCatalogService->findVisiblePublicGameBySlugOrFail($slug);
        $summary = $this->communityRatingService->getSummaryForGame((int) $game->id);

        return response()->json([
            'message' => 'Public game detail retrieved successfully.',
            'data' => new PublicGameDetailResource($game, $summary),
        ]);
    }

    /**
     * List paginated community ratings & reviews for a publicly released game.
     */
    public function reviews(PublicReviewsIndexRequest $request, string $slug): AnonymousResourceCollection
    {
        return CommunityRatingResource::collection(
            $this->communityRatingService->listPublicReviews($slug, $request->validated()),
        );
    }

    /**
     * Retrieve the public IGRS 6-tier classification guide, active indicators, simulation disclaimer, and live catalog stats.
     */
    public function ratingGuide(): JsonResponse
    {
        $guide = $this->publicCatalogService->ratingGuide();

        return response()->json([
            'message' => 'Public IGRS rating guide retrieved successfully.',
            'data' => [
                'categories' => ClassificationCategoryResource::collection($guide['categories']),
                'indicators' => ClassificationIndicatorResource::collection($guide['indicators']),
                'disclaimer' => $guide['disclaimer'],
                'stats' => $guide['stats'],
            ],
        ]);
    }

    /**
     * Stream an image asset (cover or screenshot) strictly for an approved published version of a publicly released game.
     */
    public function streamAsset(string $gameAsset): BinaryFileResponse|StreamedResponse|Response
    {
        $assetId = filter_var($gameAsset, FILTER_VALIDATE_INT);
        if ($assetId === false || $assetId < 1) {
            return response()->json([
                'message' => 'Public asset not found.',
                'code' => 'PUBLIC_ASSET_NOT_FOUND',
            ], Response::HTTP_NOT_FOUND);
        }

        $asset = $this->publicCatalogService->resolvePublicAssetOrFail($assetId);

        return $this->assetStorageService->stream($asset);
    }
}
