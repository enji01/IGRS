<?php

namespace App\Http\Controllers\Api\V1\Developer;

use App\Enums\AssetType;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Developer\UploadSubmissionAssetRequest;
use App\Http\Resources\Api\V1\GameAssetResource;
use App\Models\GameAsset;
use App\Models\Submission;
use App\Models\User;
use App\Services\GameSubmissionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\Response;

/**
 * @tags Developer Submission Assets
 */
class DeveloperAssetController extends Controller
{
    public function __construct(
        private readonly GameSubmissionService $gameSubmissionService,
    ) {}

    /**
     * Upload a private asset for a Draft submission with magic-byte inspection and per-type quota enforcement.
     *
     * @response array{message: string, data: GameAssetResource}
     */
    public function store(UploadSubmissionAssetRequest $request, Submission $submission): JsonResponse
    {
        Gate::authorize('update', $submission);

        /** @var User $user */
        $user = $request->user();
        $asset = $this->gameSubmissionService->uploadAsset(
            user: $user,
            submission: $submission,
            file: $request->file('file'),
            assetType: AssetType::from((string) $request->validated('asset_type')),
            sortOrder: (int) ($request->validated('sort_order') ?? 0),
        );

        return response()->json([
            'message' => 'Asset uploaded successfully.',
            'data' => new GameAssetResource($asset),
        ], Response::HTTP_CREATED);
    }

    /**
     * Permanently delete a single asset attached to a Draft submission.
     *
     * @response array{message: string}
     */
    public function destroy(Request $request, Submission $submission, GameAsset $asset): JsonResponse
    {
        Gate::authorize('update', $submission);

        /** @var User $user */
        $user = $request->user();
        $this->gameSubmissionService->deleteAsset($user, $submission, $asset);

        return response()->json([
            'message' => 'Asset deleted permanently.',
        ]);
    }
}
