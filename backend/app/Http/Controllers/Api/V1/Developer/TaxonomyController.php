<?php

namespace App\Http\Controllers\Api\V1\Developer;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\ClassificationIndicatorResource;
use App\Http\Resources\Api\V1\GenreResource;
use App\Http\Resources\Api\V1\PlatformResource;
use App\Services\GameSubmissionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * @tags Developer Submissions
 */
class TaxonomyController extends Controller
{
    public function __construct(
        private readonly GameSubmissionService $gameSubmissionService,
    ) {}

    /**
     * Retrieve active master genres, platforms, and IGRS content classification indicators.
     *
     * @response array{
     *     message: string,
     *     data: array{
     *         genres: AnonymousResourceCollection<GenreResource>,
     *         platforms: AnonymousResourceCollection<PlatformResource>,
     *         classification_indicators: AnonymousResourceCollection<ClassificationIndicatorResource>
     *     }
     * }
     */
    public function index(): JsonResponse
    {
        $taxonomies = $this->gameSubmissionService->getTaxonomies();

        return response()->json([
            'message' => 'Developer taxonomies retrieved successfully.',
            'data' => [
                'genres' => GenreResource::collection($taxonomies['genres']),
                'platforms' => PlatformResource::collection($taxonomies['platforms']),
                'classification_indicators' => ClassificationIndicatorResource::collection($taxonomies['classification_indicators']),
            ],
        ]);
    }
}
