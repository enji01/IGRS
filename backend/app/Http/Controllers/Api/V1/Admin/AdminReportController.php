<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Community\AdminReportsIndexRequest;
use App\Http\Requests\Api\V1\Community\ResolveCommunityReportRequest;
use App\Http\Resources\Api\V1\CommunityReportResource;
use App\Models\User;
use App\Services\AdminReportModerationService;
use Illuminate\Http\JsonResponse;

/**
 * @tags Administrator Governance
 */
class AdminReportController extends Controller
{
    public function __construct(
        private readonly AdminReportModerationService $moderationService,
    ) {}

    /**
     * List community game and review reports for Administrator moderation (/admin/reports).
     *
     * @response array{
     *     data: list<CommunityReportResource>,
     *     counts: array{open: int, in_review: int, resolved: int, dismissed: int},
     *     meta: array{current_page: int, last_page: int, per_page: int, total: int}
     * }
     */
    public function index(AdminReportsIndexRequest $request): JsonResponse
    {
        $result = $this->moderationService->listReports($request->validated());
        $paginator = $result['paginator'];

        return response()->json([
            'data' => CommunityReportResource::collection($paginator->items()),
            'counts' => $result['counts'],
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    /**
     * Moderate a community report with optional atomic soft-deletion of an infringing review (RULE-11, RULE-12).
     *
     * @response array{message: string, data: CommunityReportResource}
     */
    public function update(ResolveCommunityReportRequest $request, int $communityReport): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $report = $this->moderationService->resolveReport(
            $communityReport,
            $user,
            $request->validated(),
        );

        return response()->json([
            'message' => 'Community report moderated successfully.',
            'data' => new CommunityReportResource($report),
        ]);
    }
}
