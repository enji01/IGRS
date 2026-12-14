<?php

namespace App\Http\Controllers\Api\V1\Developer;

use App\Enums\SubmissionStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Developer\StoreDraftGameRequest;
use App\Http\Requests\Api\V1\Developer\UpdateDraftSubmissionRequest;
use App\Http\Requests\Api\V1\Developer\UpsertContentDeclarationRequest;
use App\Http\Resources\Api\V1\AiJobLogSummaryResource;
use App\Http\Resources\Api\V1\AiResultResource;
use App\Http\Resources\Api\V1\AuditTimelineItemResource;
use App\Http\Resources\Api\V1\ContentDeclarationResource;
use App\Http\Resources\Api\V1\GameResource;
use App\Http\Resources\Api\V1\RatingDecisionResource;
use App\Http\Resources\Api\V1\SubmissionResource;
use App\Models\Game;
use App\Models\Submission;
use App\Models\User;
use App\Services\GameSubmissionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

/**
 * @tags Developer Submissions
 */
class DeveloperSubmissionController extends Controller
{
    public function __construct(
        private readonly GameSubmissionService $gameSubmissionService,
    ) {}

    /**
     * List games owned by the authenticated developer studio with their latest submission summary.
     *
     * Supports filtering by latest submission status and configurable pagination size (1-100).
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $validated = $request->validate([
            'status' => ['nullable', 'string', Rule::enum(SubmissionStatus::class)],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        /** @var User $user */
        $user = $request->user();
        $status = isset($validated['status']) ? SubmissionStatus::from((string) $validated['status']) : null;
        $perPage = (int) ($validated['per_page'] ?? 15);

        return GameResource::collection(
            $this->gameSubmissionService->listDeveloperGames($user, $status, $perPage),
        );
    }

    /**
     * Create a new game metadata record, initial v1.0.0 version, and initial Draft submission atomically.
     *
     * Available to any active verified account with a registered studio profile (RULE-07).
     *
     * @response array{message: string, data: SubmissionResource}
     */
    public function store(StoreDraftGameRequest $request): JsonResponse
    {
        Gate::authorize('create', Game::class);

        /** @var User $user */
        $user = $request->user();
        $submission = $this->gameSubmissionService->createDraft($user, $request->validated());

        return response()->json([
            'message' => 'Game draft created successfully.',
            'data' => new SubmissionResource($submission),
        ], Response::HTTP_CREATED);
    }

    /**
     * Retrieve full wizard details for an owned submission including metadata, assets, and declaration.
     *
     * @response array{message: string, data: SubmissionResource}
     */
    public function show(Submission $submission): JsonResponse
    {
        Gate::authorize('view', $submission);

        $loaded = $this->gameSubmissionService->loadFullSubmission($submission);

        return response()->json([
            'message' => 'Submission draft retrieved successfully.',
            'data' => new SubmissionResource($loaded),
        ]);
    }

    /**
     * Partially update draft game metadata, taxonomy pivots, and version details while in Draft status.
     *
     * @response array{message: string, data: SubmissionResource}
     */
    public function update(UpdateDraftSubmissionRequest $request, Submission $submission): JsonResponse
    {
        Gate::authorize('update', $submission);

        /** @var User $user */
        $user = $request->user();
        $updated = $this->gameSubmissionService->updateDraft($user, $submission, $request->validated());

        return response()->json([
            'message' => 'Submission draft updated successfully.',
            'data' => new SubmissionResource($updated),
        ]);
    }

    /**
     * Permanently hard-delete an unsubmitted Draft submission and clean up all private storage assets (RULE-11).
     *
     * @response array{message: string}
     */
    public function destroy(Request $request, Submission $submission): JsonResponse
    {
        Gate::authorize('delete', $submission);

        /** @var User $user */
        $user = $request->user();
        $this->gameSubmissionService->deleteDraft($user, $submission);

        return response()->json([
            'message' => 'Submission draft permanently deleted.',
        ]);
    }

    /**
     * Perform an atomic full-sync upsert of the submission content declaration and indicator details.
     *
     * @response array{message: string, data: ContentDeclarationResource}
     */
    public function upsertDeclaration(UpsertContentDeclarationRequest $request, Submission $submission): JsonResponse
    {
        Gate::authorize('update', $submission);

        /** @var User $user */
        $user = $request->user();
        $declaration = $this->gameSubmissionService->upsertDeclaration($user, $submission, $request->validated());

        return response()->json([
            'message' => 'Content declaration saved successfully.',
            'data' => new ContentDeclarationResource($declaration),
        ]);
    }

    /**
     * Transition a complete Draft submission to Submitted status for verified developer studios (RULE-07, RULE-08, RULE-09, RULE-10).
     *
     * @response array{message: string, data: SubmissionResource}
     */
    public function submit(Request $request, Submission $submission): JsonResponse
    {
        Gate::authorize('submit', $submission);

        /** @var User $user */
        $user = $request->user();
        $submitted = $this->gameSubmissionService->submit($user, $submission);

        return response()->json([
            'message' => 'Game submission sent for IGRS verification and classification.',
            'data' => new SubmissionResource($submitted),
        ]);
    }

    /**
     * Create an editable Draft revision attempt (attempt N+1) from a revision_required submission (RULE-09, RULE-11).
     *
     * Clones active private assets and content declaration into the new Draft while keeping parent attempt immutable.
     *
     * @response array{message: string, data: SubmissionResource}
     */
    public function storeRevision(Request $request, Submission $submission): JsonResponse
    {
        $this->gameSubmissionService->resolveSubmissionContextOrFail($submission);
        Gate::authorize('createRevision', $submission);

        /** @var User $user */
        $user = $request->user();
        $revision = $this->gameSubmissionService->createRevision($user, $submission);

        return response()->json([
            'message' => 'Revision draft created successfully from parent submission.',
            'data' => new SubmissionResource($revision),
        ], Response::HTTP_CREATED);
    }

    /**
     * Retrieve consolidated submission tracker timeline, separated AI pre-rating, decision history, and sanitized audit events.
     */
    public function tracker(Submission $submission): JsonResponse
    {
        $this->gameSubmissionService->resolveSubmissionContextOrFail($submission);
        Gate::authorize('view', $submission);

        $bundle = $this->gameSubmissionService->getSubmissionTrackerBundle($submission);

        return response()->json([
            'message' => 'Submission tracker retrieved successfully.',
            'data' => [
                'submission' => new SubmissionResource($bundle['submission']),
                'ai_result' => $bundle['ai_result'] !== null
                    ? new AiResultResource($bundle['ai_result'])
                    : null,
                'latest_ai_job' => $bundle['latest_ai_job'] !== null
                    ? new AiJobLogSummaryResource($bundle['latest_ai_job'])
                    : null,
                'decision_history' => RatingDecisionResource::collection($bundle['decision_history']),
                'audit_timeline' => AuditTimelineItemResource::collection($bundle['audit_timeline']),
            ],
        ]);
    }
}
