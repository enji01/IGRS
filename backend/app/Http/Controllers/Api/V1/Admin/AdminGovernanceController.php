<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\AdminAuditLogResource;
use App\Models\User;
use App\Services\AdminGovernanceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * @tags Admin Governance & Audit Logs
 */
class AdminGovernanceController extends Controller
{
    public function __construct(
        private readonly AdminGovernanceService $adminGovernanceService,
    ) {}

    /**
     * Retrieve Admin governance dashboard metrics, active IGRS settings counts, and 5 most recent audit log events.
     */
    public function dashboard(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $summary = $this->adminGovernanceService->getDashboardSummary($user);

        return response()->json([
            'message' => 'Admin governance dashboard retrieved successfully.',
            'data' => [
                'user_counts' => [
                    'total' => (int) $summary['user_counts']['total'],
                    'active' => (int) $summary['user_counts']['active'],
                    'suspended' => (int) $summary['user_counts']['suspended'],
                    'archived' => (int) $summary['user_counts']['archived'],
                ],
                'developer_counts' => [
                    'pending' => (int) $summary['developer_counts']['pending'],
                    'verified' => (int) $summary['developer_counts']['verified'],
                    'rejected' => (int) $summary['developer_counts']['rejected'],
                ],
                'submission_counts' => [
                    'total_games' => (int) $summary['submission_counts']['total_games'],
                    'released_games' => (int) $summary['submission_counts']['released_games'],
                    'in_review' => (int) $summary['submission_counts']['in_review'],
                    'revision_required' => (int) $summary['submission_counts']['revision_required'],
                    'approved' => (int) $summary['submission_counts']['approved'],
                    'rejected' => (int) $summary['submission_counts']['rejected'],
                ],
                'settings_counts' => [
                    'categories_count' => (int) $summary['settings_counts']['categories_count'],
                    'active_indicators_count' => (int) $summary['settings_counts']['active_indicators_count'],
                    'total_indicators_count' => (int) $summary['settings_counts']['total_indicators_count'],
                ],
                'recent_audit_logs' => AdminAuditLogResource::collection($summary['recent_audit_logs']),
                'unread_notifications_count' => (int) $summary['unread_notifications_count'],
            ],
        ]);
    }

    /**
     * Query the immutable append-only audit trail with actor, action, and date range filters (RULE-12).
     */
    public function auditLogs(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'actor_type' => ['nullable', 'string', 'in:human,system'],
            'action' => ['nullable', 'string', 'max:100'],
            'date_from' => ['nullable', 'date_format:Y-m-d'],
            'date_to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:date_from'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        return AdminAuditLogResource::collection(
            $this->adminGovernanceService->listAuditLogs($filters),
        );
    }
}
