<?php

namespace App\Http\Controllers\Api\V1\Developer;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Developer\StoreGameVersionRequest;
use App\Http\Requests\Api\V1\Developer\UpdateGameReleaseStatusRequest;
use App\Http\Resources\Api\V1\DeveloperGameDetailResource;
use App\Http\Resources\Api\V1\DeveloperProfileResource;
use App\Http\Resources\Api\V1\GameResource;
use App\Http\Resources\Api\V1\SubmissionResource;
use App\Models\Game;
use App\Models\User;
use App\Services\GameSubmissionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\Response;

/**
 * @tags Developer Games & Versions
 */
class DeveloperGameController extends Controller
{
    public function __construct(
        private readonly GameSubmissionService $gameSubmissionService,
    ) {}

    /**
     * Retrieve developer studio dashboard status summary, aggregated submission counts, and unread notification count.
     */
    public function dashboard(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $summary = $this->gameSubmissionService->getDeveloperDashboard($user);

        return response()->json([
            'message' => 'Developer dashboard retrieved successfully.',
            'data' => [
                'studio_profile' => $summary['studio_profile'] !== null
                    ? new DeveloperProfileResource($summary['studio_profile'])
                    : null,
                'profile_archived' => (bool) $summary['profile_archived'],
                'counts' => [
                    'total_games' => (int) $summary['counts']['total_games'],
                    'draft_count' => (int) $summary['counts']['draft_count'],
                    'in_review_count' => (int) $summary['counts']['in_review_count'],
                    'revision_required_count' => (int) $summary['counts']['revision_required_count'],
                    'approved_count' => (int) $summary['counts']['approved_count'],
                    'rejected_count' => (int) $summary['counts']['rejected_count'],
                    'released_count' => (int) $summary['counts']['released_count'],
                ],
                'recent_submissions' => GameResource::collection($summary['recent_submissions']),
                'unread_notifications_count' => (int) $summary['unread_notifications_count'],
            ],
        ]);
    }

    /**
     * Retrieve full version history, submission attempts, and decision feedback for an owned game.
     *
     * @response array{message: string, data: DeveloperGameDetailResource}
     */
    public function show(Game $game): JsonResponse
    {
        Gate::authorize('view', $game);

        $loaded = $this->gameSubmissionService->getGameDetailForDeveloper($game);

        return response()->json([
            'message' => 'Developer game detail retrieved successfully.',
            'data' => new DeveloperGameDetailResource($loaded),
        ]);
    }

    /**
     * Create a subsequent game version (Minor Patch or Content Update) and its initial Draft submission.
     *
     * Requires a verified developer studio profile and no open non-terminal submission on the game (RULE-07, RULE-08).
     *
     * @response array{message: string, data: SubmissionResource}
     */
    public function storeVersion(StoreGameVersionRequest $request, Game $game): JsonResponse
    {
        Gate::authorize('createVersion', $game);

        /** @var User $user */
        $user = $request->user();
        $submission = $this->gameSubmissionService->createVersion($user, $game, $request->validated());

        return response()->json([
            'message' => 'New game version draft created successfully.',
            'data' => new SubmissionResource($submission),
        ], Response::HTTP_CREATED);
    }

    /**
     * Toggle public release visibility (Unreleased vs Released) for an officially classified game (RULE-03).
     *
     * @response array{message: string, data: GameResource}
     */
    public function updateReleaseStatus(UpdateGameReleaseStatusRequest $request, Game $game): JsonResponse
    {
        Gate::authorize('updateReleaseStatus', $game);

        /** @var User $user */
        $user = $request->user();
        $updatedGame = $this->gameSubmissionService->updateReleaseStatus($user, $game, $request->validated());

        return response()->json([
            'message' => 'Game release visibility updated successfully.',
            'data' => new GameResource($updatedGame),
        ]);
    }
}
