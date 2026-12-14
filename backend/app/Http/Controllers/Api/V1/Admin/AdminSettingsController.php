<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\StoreIndicatorRequest;
use App\Http\Requests\Api\V1\Admin\UpdateCategorySettingRequest;
use App\Http\Requests\Api\V1\Admin\UpdateIndicatorRequest;
use App\Http\Resources\Api\V1\ClassificationCategoryResource;
use App\Http\Resources\Api\V1\ClassificationIndicatorResource;
use App\Models\ClassificationCategory;
use App\Models\ClassificationIndicator;
use App\Models\User;
use App\Services\AdminGovernanceService;
use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpFoundation\Response;

/**
 * @tags Admin IGRS System Settings
 */
class AdminSettingsController extends Controller
{
    public function __construct(
        private readonly AdminGovernanceService $adminGovernanceService,
    ) {}

    /**
     * List the 6 locked IGRS age categories (RULE-02) and all classification content indicators.
     */
    public function index(): JsonResponse
    {
        $settings = $this->adminGovernanceService->getSettings();

        return response()->json([
            'message' => 'IGRS classification settings retrieved successfully.',
            'data' => [
                'categories' => ClassificationCategoryResource::collection($settings['categories']),
                'indicators' => ClassificationIndicatorResource::collection($settings['indicators']),
            ],
        ]);
    }

    /**
     * Update descriptive label or guidance text of an official IGRS category without altering RULE-02 locked fields.
     *
     * @response array{message: string, data: ClassificationCategoryResource}
     */
    public function updateCategory(
        UpdateCategorySettingRequest $request,
        ClassificationCategory $category,
    ): JsonResponse {
        /** @var User $actor */
        $actor = $request->user();
        $updated = $this->adminGovernanceService->updateCategorySetting(
            actor: $actor,
            category: $category,
            validated: $request->validated(),
        );

        return response()->json([
            'message' => 'Classification category setting updated successfully.',
            'data' => new ClassificationCategoryResource($updated),
        ]);
    }

    /**
     * Register a new classification indicator for developer declarations, AI pre-rating, and manual evaluation.
     *
     * @response array{message: string, data: ClassificationIndicatorResource}
     */
    public function storeIndicator(StoreIndicatorRequest $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $indicator = $this->adminGovernanceService->storeIndicator(
            actor: $actor,
            validated: $request->validated(),
        );

        return response()->json([
            'message' => 'Classification indicator created successfully.',
            'data' => new ClassificationIndicatorResource($indicator),
        ], Response::HTTP_CREATED);
    }

    /**
     * Update or toggle an existing classification indicator while protecting the last active indicator.
     *
     * @response array{message: string, data: ClassificationIndicatorResource}
     */
    public function updateIndicator(
        UpdateIndicatorRequest $request,
        ClassificationIndicator $indicator,
    ): JsonResponse {
        /** @var User $actor */
        $actor = $request->user();
        $updated = $this->adminGovernanceService->updateIndicator(
            actor: $actor,
            indicator: $indicator,
            validated: $request->validated(),
        );

        return response()->json([
            'message' => 'Classification indicator updated successfully.',
            'data' => new ClassificationIndicatorResource($updated),
        ]);
    }
}
