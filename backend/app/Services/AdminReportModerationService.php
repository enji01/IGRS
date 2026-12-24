<?php

namespace App\Services;

use App\Enums\CommunityReportStatus;
use App\Enums\CommunityReportTargetType;
use App\Models\CommunityRating;
use App\Models\CommunityReport;
use App\Models\Game;
use App\Models\Submission;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

/**
 * Handles Administrator community report moderation queue and atomic RULE-11/RULE-12 resolution.
 */
class AdminReportModerationService
{
    public function __construct(
        private readonly CommunityRatingService $communityRatingService,
        private readonly AuditLogService $auditLogService,
        private readonly InAppNotificationService $notificationService,
    ) {}

    /**
     * @param  array{status?: ?string, target_type?: ?string, search?: ?string, per_page?: int|string|null}  $filters
     * @return array{paginator: LengthAwarePaginator<int, CommunityReport>, counts: array{open: int, in_review: int, resolved: int, dismissed: int}}
     */
    public function listReports(array $filters): array
    {
        $countsRow = CommunityReport::query()
            ->selectRaw(
                "COALESCE(SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END), 0) AS open_count,
                COALESCE(SUM(CASE WHEN status = 'in_review' THEN 1 ELSE 0 END), 0) AS in_review_count,
                COALESCE(SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END), 0) AS resolved_count,
                COALESCE(SUM(CASE WHEN status = 'dismissed' THEN 1 ELSE 0 END), 0) AS dismissed_count",
            )
            ->first();

        $query = CommunityReport::query()
            ->with([
                'game' => fn ($q) => $q->withTrashed(),
                'reporter' => fn ($q) => $q->withTrashed()->select(['id', 'full_name', 'username']),
                'resolver' => fn ($q) => $q->withTrashed()->select(['id', 'full_name', 'username']),
                'reportedRating' => fn ($q) => $q->withTrashed()->with([
                    'user' => fn ($uq) => $uq->withTrashed()->select(['id', 'full_name', 'username', 'profile_picture', 'account_status']),
                ]),
            ]);

        $status = (string) ($filters['status'] ?? 'open');
        if ($status !== '' && $status !== 'all') {
            $query->where('status', $status);
        }

        $targetType = (string) ($filters['target_type'] ?? 'all');
        if ($targetType !== '' && $targetType !== 'all') {
            $query->where('target_type', $targetType);
        }

        if (! empty($filters['search'])) {
            $escaped = str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], (string) $filters['search']);
            $query->where(function (Builder $q) use ($escaped): void {
                $q->where('description', 'like', "%{$escaped}%")
                    ->orWhereHas('game', fn (Builder $gq): Builder => $gq->withTrashed()->where('title', 'like', "%{$escaped}%"));
            });
        }

        $perPage = min(30, max(1, (int) ($filters['per_page'] ?? 15)));

        $paginator = $query
            ->orderByRaw("CASE WHEN status = 'open' THEN 0 WHEN status = 'in_review' THEN 1 ELSE 2 END ASC")
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($perPage);

        return [
            'paginator' => $paginator,
            'counts' => [
                'open' => (int) ($countsRow?->open_count ?? 0),
                'in_review' => (int) ($countsRow?->in_review_count ?? 0),
                'resolved' => (int) ($countsRow?->resolved_count ?? 0),
                'dismissed' => (int) ($countsRow?->dismissed_count ?? 0),
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    public function resolveReport(int $reportId, User $admin, array $validated): CommunityReport
    {
        $lookup = CommunityReport::query()
            ->select(['id', 'game_id', 'reported_rating_id'])
            ->find($reportId);

        if (! $lookup instanceof CommunityReport) {
            throw new HttpResponseException(response()->json([
                'message' => 'Community report not found.',
                'code' => 'COMMUNITY_REPORT_NOT_FOUND',
            ], Response::HTTP_NOT_FOUND));
        }

        $gameId = (int) $lookup->game_id;
        $ratingId = $lookup->reported_rating_id !== null ? (int) $lookup->reported_rating_id : null;
        $adminId = (int) $admin->id;

        /** @var array{report: CommunityReport, reporterId: int, removedAuthorId: ?int, gameTitle: string, nextStatus: CommunityReportStatus, reviewRemovedNow: bool} $txResult */
        $txResult = DB::transaction(function () use ($reportId, $gameId, $ratingId, $adminId, $validated): array {
            $lockedGame = Game::withTrashed()
                ->with(['developerProfile' => fn ($q) => $q->withTrashed()])
                ->whereKey($gameId)
                ->lockForUpdate()
                ->first();

            $lockedAdmin = $this->communityRatingService->lockActiveVerifiedUserOrFail($adminId);
            if (! $lockedAdmin->hasRole('admin')) {
                throw new HttpResponseException(response()->json([
                    'message' => 'Only Administrators may moderate community reports.',
                    'code' => 'FORBIDDEN',
                ], Response::HTTP_FORBIDDEN));
            }

            $lockedRating = $ratingId !== null
                ? CommunityRating::withTrashed()->whereKey($ratingId)->lockForUpdate()->first()
                : null;

            $lockedReport = CommunityReport::query()
                ->whereKey($reportId)
                ->lockForUpdate()
                ->first();

            if (! $lockedReport instanceof CommunityReport || ! $lockedGame instanceof Game) {
                throw new HttpResponseException(response()->json([
                    'message' => 'Community report not found.',
                    'code' => 'COMMUNITY_REPORT_NOT_FOUND',
                ], Response::HTTP_NOT_FOUND));
            }

            $isOwnStudio = $lockedGame->developerProfile !== null
                && (int) $lockedGame->developerProfile->user_id === (int) $lockedAdmin->id;
            $isSubmitter = Submission::withTrashed()
                ->whereHas('gameVersion', fn (Builder $vq): Builder => $vq->withTrashed()->where('game_id', $lockedGame->id))
                ->where('submitted_by', $lockedAdmin->id)
                ->exists();

            if (
                (int) $lockedReport->reporter_id === (int) $lockedAdmin->id
                || ($lockedRating instanceof CommunityRating && (int) $lockedRating->user_id === (int) $lockedAdmin->id)
                || $isOwnStudio
                || $isSubmitter
            ) {
                throw new HttpResponseException(response()->json([
                    'message' => 'Administrators cannot moderate reports involving their own account, reviews, or studio games (RULE-06).',
                    'code' => 'COI_SELF_MODERATION_FORBIDDEN',
                ], Response::HTTP_FORBIDDEN));
            }

            $nextStatus = CommunityReportStatus::from((string) $validated['status']);
            $removeReview = (bool) ($validated['remove_reported_review'] ?? false);
            $requestedAction = isset($validated['action_taken']) ? (string) $validated['action_taken'] : null;

            if (
                $removeReview
                && ($lockedReport->target_type !== CommunityReportTargetType::CommunityRating || $nextStatus !== CommunityReportStatus::Resolved)
            ) {
                throw ValidationException::withMessages([
                    'remove_reported_review' => ['Review removal is only valid when resolving a community_rating report.'],
                ]);
            }

            if ($requestedAction === 'review_removed' && ! $removeReview) {
                throw ValidationException::withMessages([
                    'action_taken' => ['action_taken=review_removed requires remove_reported_review=true.'],
                ]);
            }

            if ($removeReview && $requestedAction !== null && $requestedAction !== 'review_removed') {
                throw ValidationException::withMessages([
                    'action_taken' => ['action_taken cannot contradict remove_reported_review=true.'],
                ]);
            }

            if ($requestedAction === 'warning_issued' && $nextStatus !== CommunityReportStatus::Resolved) {
                throw ValidationException::withMessages([
                    'action_taken' => ['action_taken=warning_issued is only valid when resolving a report.'],
                ]);
            }

            $currentStatus = $lockedReport->status;
            if ($currentStatus->isTerminal()) {
                throw new HttpResponseException(response()->json([
                    'message' => 'Community report is already in a final status and cannot be modified.',
                    'code' => 'REPORT_ALREADY_CLOSED',
                ], Response::HTTP_CONFLICT));
            }

            if (! $currentStatus->canTransitionTo($nextStatus)) {
                throw new HttpResponseException(response()->json([
                    'message' => "Cannot transition community report from {$currentStatus->value} to {$nextStatus->value}.",
                    'code' => 'INVALID_STATUS_TRANSITION',
                ], Response::HTTP_CONFLICT));
            }

            $reviewRemovedNow = false;
            $removedAuthorId = null;

            if ($removeReview && $lockedRating instanceof CommunityRating) {
                if (! $lockedRating->trashed()) {
                    $ratingOldValues = [
                        'overall_rating' => $lockedRating->overall_rating,
                        'review_title' => $lockedRating->review_title,
                        'deleted_at' => null,
                    ];

                    $lockedRating->delete();
                    $reviewRemovedNow = true;
                    $removedAuthorId = (int) $lockedRating->user_id;

                    $this->auditLogService->record(
                        action: 'community_rating.moderated_deleted',
                        auditable: $lockedRating,
                        actor: $lockedAdmin,
                        oldValues: $ratingOldValues,
                        newValues: [
                            'deleted_at' => $lockedRating->deleted_at?->toIso8601String(),
                            'report_id' => $lockedReport->id,
                        ],
                    );
                }
            }

            $resolvedAction = $removeReview
                ? 'review_removed'
                : ($requestedAction ?? ($nextStatus === CommunityReportStatus::InReview ? null : 'none'));

            $oldValues = [
                'status' => $currentStatus->value,
                'resolved_by' => $lockedReport->resolved_by,
                'action_taken' => $lockedReport->action_taken,
                'resolution_notes' => $lockedReport->resolution_notes,
            ];

            $notes = $validated['resolution_notes'] ?? $lockedReport->resolution_notes;

            $lockedReport->forceFill([
                'status' => $nextStatus,
                'resolved_by' => $lockedAdmin->id,
                'resolved_at' => $nextStatus === CommunityReportStatus::InReview ? null : now(),
                'resolution_notes' => $notes,
                'action_taken' => $resolvedAction,
            ])->save();

            $this->auditLogService->record(
                action: 'community_report.updated',
                auditable: $lockedReport,
                actor: $lockedAdmin,
                oldValues: $oldValues,
                newValues: [
                    'status' => $nextStatus->value,
                    'resolved_by' => $lockedAdmin->id,
                    'action_taken' => $resolvedAction,
                    'resolution_notes' => $notes,
                ],
            );

            return [
                'report' => $lockedReport,
                'reporterId' => (int) $lockedReport->reporter_id,
                'removedAuthorId' => $removedAuthorId,
                'gameTitle' => $lockedGame->title,
                'nextStatus' => $nextStatus,
                'reviewRemovedNow' => $reviewRemovedNow,
            ];
        });

        $report = $txResult['report'];
        DB::afterCommit(function () use ($report, $txResult): void {
            if ($txResult['nextStatus'] === CommunityReportStatus::Resolved || $txResult['nextStatus'] === CommunityReportStatus::Dismissed) {
                $verb = $txResult['nextStatus'] === CommunityReportStatus::Resolved ? 'ditindaklanjuti' : 'ditutup';
                $this->notificationService->notifyAccountIfEligible(
                    userId: $txResult['reporterId'],
                    eventType: 'community_report_resolved',
                    title: "Laporan Moderasi Selesai — {$txResult['gameTitle']}",
                    body: "Laporan Anda telah {$verb} oleh Administrator.",
                    actionUrl: '/dashboard',
                    metadata: [
                        'community_report_id' => $report->id,
                        'status' => $txResult['nextStatus']->value,
                        'action_taken' => $report->action_taken,
                    ],
                );
            }

            if ($txResult['reviewRemovedNow'] && $txResult['removedAuthorId'] !== null) {
                $this->notificationService->notifyAccountIfEligible(
                    userId: $txResult['removedAuthorId'],
                    eventType: 'community_rating_moderated',
                    title: "Ulasan Dihapus Moderator — {$txResult['gameTitle']}",
                    body: 'Ulasan Anda telah disembunyikan oleh Administrator karena melanggar pedoman komunitas.',
                    actionUrl: '/dashboard',
                    metadata: [
                        'community_report_id' => $report->id,
                        'game_id' => $report->game_id,
                    ],
                );
            }
        });

        $report->load([
            'game' => fn ($q) => $q->withTrashed(),
            'reporter' => fn ($q) => $q->withTrashed()->select(['id', 'full_name', 'username']),
            'resolver' => fn ($q) => $q->withTrashed()->select(['id', 'full_name', 'username']),
        ]);

        if ($report->target_type === CommunityReportTargetType::CommunityRating) {
            $report->load([
                'reportedRating' => fn ($q) => $q->withTrashed()->with([
                    'user' => fn ($uq) => $uq->withTrashed()->select(['id', 'full_name', 'username', 'profile_picture', 'account_status']),
                ]),
            ]);
        }

        return $report;
    }
}
