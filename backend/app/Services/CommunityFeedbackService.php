<?php

namespace App\Services;

use App\Enums\AccountStatus;
use App\Enums\CommunityReportReason;
use App\Enums\CommunityReportStatus;
use App\Enums\CommunityReportTargetType;
use App\Enums\ContentFeedbackStatus;
use App\Enums\ContentFeedbackType;
use App\Enums\ContentSeverity;
use App\Models\ClassificationIndicator;
use App\Models\CommunityRating;
use App\Models\CommunityReport;
use App\Models\ContentFeedback;
use App\Models\DeveloperProfile;
use App\Models\Game;
use App\Models\GameVersion;
use App\Models\Submission;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

/**
 * Handles Community Content Feedback, Game/Review Reports, Player Activity Hub, and Evaluator Feedback triage.
 */
class CommunityFeedbackService
{
    public function __construct(
        private readonly PublicCatalogService $publicCatalogService,
        private readonly CommunityRatingService $communityRatingService,
        private readonly AuditLogService $auditLogService,
        private readonly InAppNotificationService $notificationService,
    ) {}

    /**
     * @return array{
     *     game: Game,
     *     can_submit_feedback: bool,
     *     feedback_conflict_code: ?string,
     *     feedback_conflict_reason: ?string,
     *     can_submit_report: bool,
     *     report_conflict_code: ?string,
     *     report_conflict_reason: ?string,
     *     indicators: Collection<int, ClassificationIndicator>,
     *     recent_reviews: Collection<int, CommunityRating>
     * }
     */
    public function getFeedbackContext(string $slug, User $actor): array
    {
        $game = $this->publicCatalogService->findVisiblePublicGameBySlugOrFail($slug);
        $actor->loadMissing(['roles:id,slug']);

        $feedbackConflict = $this->communityRatingService->resolveGameInteractionConflict(
            $game,
            $actor,
            'feedback',
        );

        $reportConflict = $actor->hasRole('player')
            ? null
            : [
                'code' => 'PLAYER_ROLE_REQUIRED',
                'message' => 'Only accounts with the Player role may submit community reports.',
            ];

        $indicators = ClassificationIndicator::query()
            ->where('is_active', true)
            ->with('defaultMinAgeCategory')
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        $recentReviews = CommunityRating::query()
            ->where('game_id', $game->id)
            ->where('user_id', '!=', $actor->id)
            ->whereNotNull('review_body')
            ->whereHas('user', fn (Builder $q): Builder => $q->where('account_status', AccountStatus::Active->value))
            ->with('user:id,full_name,username,profile_picture,account_status')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(25)
            ->get();

        return [
            'game' => $game,
            'can_submit_feedback' => $feedbackConflict === null,
            'feedback_conflict_code' => $feedbackConflict['code'] ?? null,
            'feedback_conflict_reason' => $feedbackConflict['message'] ?? null,
            'can_submit_report' => $reportConflict === null,
            'report_conflict_code' => $reportConflict['code'] ?? null,
            'report_conflict_reason' => $reportConflict['message'] ?? null,
            'indicators' => $indicators,
            'recent_reviews' => $recentReviews,
        ];
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    public function submitContentFeedback(string $slug, User $actor, array $validated): ContentFeedback
    {
        $visibleGame = $this->publicCatalogService->findVisiblePublicGameBySlugOrFail($slug);
        $gameId = (int) $visibleGame->id;
        $userId = (int) $actor->id;

        /** @var array{feedback: ContentFeedback, gameTitle: string, excludeEvaluatorIds: list<int>} $txResult */
        $txResult = DB::transaction(function () use ($gameId, $userId, $validated): array {
            $lockedGame = $this->lockVisiblePublicGameOrFail($gameId);
            $lockedUser = $this->communityRatingService->lockActiveVerifiedUserOrFail($userId);

            $conflict = $this->communityRatingService->resolveGameInteractionConflict(
                $lockedGame,
                $lockedUser,
                'feedback',
            );
            if ($conflict !== null) {
                throw new HttpResponseException(response()->json([
                    'message' => $conflict['message'],
                    'code' => $conflict['code'],
                ], Response::HTTP_FORBIDDEN));
            }

            $indicatorId = isset($validated['indicator_id']) ? (int) $validated['indicator_id'] : null;

            if ($indicatorId !== null) {
                $indicatorActive = ClassificationIndicator::query()
                    ->whereKey($indicatorId)
                    ->where('is_active', true)
                    ->exists();

                if (! $indicatorActive) {
                    throw ValidationException::withMessages([
                        'indicator_id' => ['The selected classification indicator is invalid or inactive.'],
                    ]);
                }
            }

            $pendingExists = ContentFeedback::query()
                ->where('game_id', $lockedGame->id)
                ->where('user_id', $lockedUser->id)
                ->where('status', ContentFeedbackStatus::Pending->value)
                ->when(
                    $indicatorId !== null,
                    fn (Builder $q): Builder => $q->where('indicator_id', $indicatorId),
                    fn (Builder $q): Builder => $q->whereNull('indicator_id'),
                )
                ->lockForUpdate()
                ->exists();

            if ($pendingExists) {
                throw new HttpResponseException(response()->json([
                    'message' => 'You already have a pending content feedback entry for this indicator on this game.',
                    'code' => 'FEEDBACK_ALREADY_PENDING',
                ], Response::HTTP_CONFLICT));
            }

            $publishedVersionId = GameVersion::query()
                ->where('game_id', $lockedGame->id)
                ->where('is_published_version', true)
                ->orderByDesc('id')
                ->value('id');

            $feedback = new ContentFeedback;
            $feedback->forceFill([
                'game_id' => $lockedGame->id,
                'game_version_id' => $publishedVersionId !== null ? (int) $publishedVersionId : null,
                'user_id' => $lockedUser->id,
                'indicator_id' => $indicatorId,
                'feedback_type' => ContentFeedbackType::from((string) $validated['feedback_type']),
                'suggested_severity' => isset($validated['suggested_severity'])
                    ? ContentSeverity::from((string) $validated['suggested_severity'])
                    : null,
                'description' => (string) $validated['description'],
                'evidence_note' => $validated['evidence_note'] ?? null,
                'status' => ContentFeedbackStatus::Pending,
            ])->save();

            $this->auditLogService->record(
                action: 'content_feedback.created',
                auditable: $feedback,
                actor: $lockedUser,
                oldValues: [],
                newValues: [
                    'game_id' => $lockedGame->id,
                    'feedback_type' => $feedback->feedback_type->value,
                    'indicator_id' => $indicatorId,
                    'status' => $feedback->status->value,
                ],
            );

            $submitterIds = Submission::withTrashed()
                ->whereHas('gameVersion', fn (Builder $vq): Builder => $vq->withTrashed()->where('game_id', $lockedGame->id))
                ->pluck('submitted_by')
                ->map(fn ($id): int => (int) $id)
                ->all();

            $excludeIds = array_values(array_unique(array_filter([
                $lockedUser->id,
                $lockedGame->developerProfile?->user_id !== null ? (int) $lockedGame->developerProfile->user_id : 0,
                ...$submitterIds,
            ], fn (int $id): bool => $id > 0)));

            return [
                'feedback' => $feedback,
                'gameTitle' => $lockedGame->title,
                'excludeEvaluatorIds' => $excludeIds,
            ];
        });

        $feedback = $txResult['feedback'];
        DB::afterCommit(function () use ($feedback, $txResult): void {
            $this->notificationService->notifyRoles(
                roleSlugs: ['evaluator'],
                eventType: 'content_feedback_submitted',
                title: "Masukan Konten Komunitas Baru — {$txResult['gameTitle']}",
                body: 'Seorang pemain mengirimkan masukan indikator konten untuk ditinjau Evaluator.',
                actionUrl: '/evaluator',
                metadata: [
                    'content_feedback_id' => $feedback->id,
                    'game_id' => $feedback->game_id,
                ],
                excludeUserIds: $txResult['excludeEvaluatorIds'],
            );
        });

        return $feedback->load([
            'game',
            'gameVersion',
            'indicator.defaultMinAgeCategory',
            'user:id,full_name,username',
        ]);
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    public function submitCommunityReport(string $slug, User $actor, array $validated): CommunityReport
    {
        $visibleGame = $this->publicCatalogService->findVisiblePublicGameBySlugOrFail($slug);
        $gameId = (int) $visibleGame->id;
        $userId = (int) $actor->id;

        /** @var array{report: CommunityReport, gameTitle: string, reporterId: int} $txResult */
        $txResult = DB::transaction(function () use ($gameId, $userId, $validated): array {
            $lockedGame = $this->lockVisiblePublicGameOrFail($gameId);
            $lockedUser = $this->communityRatingService->lockActiveVerifiedUserOrFail($userId);

            if (! $lockedUser->hasRole('player')) {
                throw new HttpResponseException(response()->json([
                    'message' => 'Only accounts with the Player role may submit community reports.',
                    'code' => 'PLAYER_ROLE_REQUIRED',
                ], Response::HTTP_FORBIDDEN));
            }

            $targetType = CommunityReportTargetType::from((string) $validated['target_type']);
            $rawTargetId = isset($validated['target_id']) ? (int) $validated['target_id'] : null;

            $resolvedTargetId = $lockedGame->id;
            $reportedRatingId = null;

            if ($targetType === CommunityReportTargetType::Game) {
                if ($rawTargetId !== null && $rawTargetId !== (int) $lockedGame->id) {
                    throw ValidationException::withMessages([
                        'target_id' => ['The specified game target_id does not match the requested game.'],
                    ]);
                }
            } else {
                if ($rawTargetId === null || $rawTargetId < 1) {
                    throw ValidationException::withMessages([
                        'target_id' => ['A valid community_rating target_id is required when target_type is community_rating.'],
                    ]);
                }

                // Lock only the target review row; validate author active status with an unlocked read to prevent InnoDB users lock-order deadlocks.
                $targetRating = CommunityRating::query()
                    ->whereKey($rawTargetId)
                    ->where('game_id', $lockedGame->id)
                    ->lockForUpdate()
                    ->first();

                $authorActive = $targetRating instanceof CommunityRating
                    && User::query()
                        ->whereKey($targetRating->user_id)
                        ->where('account_status', AccountStatus::Active->value)
                        ->exists();

                if (! $targetRating instanceof CommunityRating || ! $authorActive) {
                    throw new HttpResponseException(response()->json([
                        'message' => 'Reported review was not found on this public game.',
                        'code' => 'REPORTED_TARGET_NOT_FOUND',
                    ], Response::HTTP_NOT_FOUND));
                }

                if ((int) $targetRating->user_id === (int) $lockedUser->id) {
                    throw new HttpResponseException(response()->json([
                        'message' => 'You cannot submit a moderation report against your own review.',
                        'code' => 'SELF_REPORT_FORBIDDEN',
                    ], Response::HTTP_FORBIDDEN));
                }

                $resolvedTargetId = (int) $targetRating->id;
                $reportedRatingId = (int) $targetRating->id;
                $reportedAuthorId = (int) $targetRating->user_id;
            }

            $openExists = CommunityReport::query()
                ->where('reporter_id', $lockedUser->id)
                ->where('target_type', $targetType->value)
                ->where('target_id', $resolvedTargetId)
                ->whereIn('status', [
                    CommunityReportStatus::Open->value,
                    CommunityReportStatus::InReview->value,
                ])
                ->lockForUpdate()
                ->exists();

            if ($openExists) {
                throw new HttpResponseException(response()->json([
                    'message' => 'You already have an open report for this target.',
                    'code' => 'REPORT_ALREADY_OPEN',
                ], Response::HTTP_CONFLICT));
            }

            $report = new CommunityReport;
            $report->forceFill([
                'game_id' => $lockedGame->id,
                'reporter_id' => $lockedUser->id,
                'target_type' => $targetType,
                'target_id' => $resolvedTargetId,
                'reported_rating_id' => $reportedRatingId,
                'reason_category' => CommunityReportReason::from((string) $validated['reason_category']),
                'description' => (string) $validated['description'],
                'status' => CommunityReportStatus::Open,
            ])->save();

            $this->auditLogService->record(
                action: 'community_report.created',
                auditable: $report,
                actor: $lockedUser,
                oldValues: [],
                newValues: [
                    'game_id' => $lockedGame->id,
                    'target_type' => $report->target_type->value,
                    'target_id' => $resolvedTargetId,
                    'reason_category' => $report->reason_category->value,
                    'status' => $report->status->value,
                ],
            );

            $submitterIds = Submission::withTrashed()
                ->whereHas('gameVersion', fn (Builder $vq): Builder => $vq->withTrashed()->where('game_id', $lockedGame->id))
                ->pluck('submitted_by')
                ->map(fn ($id): int => (int) $id)
                ->all();

            $excludeAdminIds = array_values(array_unique(array_filter([
                (int) $lockedUser->id,
                $reportedAuthorId ?? 0,
                $lockedGame->developerProfile?->user_id !== null ? (int) $lockedGame->developerProfile->user_id : 0,
                ...$submitterIds,
            ], fn (int $id): bool => $id > 0)));

            return [
                'report' => $report,
                'gameTitle' => $lockedGame->title,
                'excludeAdminIds' => $excludeAdminIds,
            ];
        });

        $report = $txResult['report'];
        DB::afterCommit(function () use ($report, $txResult): void {
            $this->notificationService->notifyRoles(
                roleSlugs: ['admin'],
                eventType: 'community_report_submitted',
                title: "Laporan Moderasi Baru — {$txResult['gameTitle']}",
                body: 'Laporan komunitas baru menunggu pemeriksaan Administrator.',
                actionUrl: '/admin/reports',
                metadata: [
                    'community_report_id' => $report->id,
                    'target_type' => $report->target_type->value,
                ],
                excludeUserIds: $txResult['excludeAdminIds'],
            );
        });

        $report->load([
            'game',
            'reporter:id,full_name,username',
        ]);

        if ($report->target_type === CommunityReportTargetType::CommunityRating) {
            $report->load(['reportedRating.user:id,full_name,username,profile_picture,account_status']);
        }

        return $report;
    }

    /**
     * @param  array{tab?: ?string, per_page?: int|string|null}  $filters
     * @return array{
     *     tab: string,
     *     summary: array{ratings_count: int, feedbacks_count: int, reports_count: int},
     *     ratings: LengthAwarePaginator|Collection,
     *     feedbacks: LengthAwarePaginator|Collection,
     *     reports: LengthAwarePaginator|Collection,
     *     meta: ?array{current_page: int, last_page: int, per_page: int, total: int}
     * }
     */
    public function listPlayerActivity(User $actor, array $filters): array
    {
        $tab = (string) ($filters['tab'] ?? 'overview');
        $perPage = min(20, max(1, (int) ($filters['per_page'] ?? 10)));
        $userId = (int) $actor->id;

        $ratingsQuery = CommunityRating::query()
            ->where('user_id', $userId)
            ->with(['game' => fn ($q) => $q->withTrashed()->select(['id', 'title', 'slug', 'release_status'])])
            ->orderByDesc('updated_at')
            ->orderByDesc('id');

        $feedbacksQuery = ContentFeedback::query()
            ->where('user_id', $userId)
            ->with([
                'game' => fn ($q) => $q->withTrashed()->select(['id', 'title', 'slug', 'release_status']),
                'gameVersion' => fn ($q) => $q->withTrashed()->select(['id', 'version_number']),
                'indicator.defaultMinAgeCategory',
                'reviewer' => fn ($q) => $q->withTrashed()->select(['id', 'full_name', 'username']),
            ])
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        $reportsQuery = CommunityReport::query()
            ->where('reporter_id', $userId)
            ->with([
                'game' => fn ($q) => $q->withTrashed()->select(['id', 'title', 'slug', 'release_status']),
                'resolver' => fn ($q) => $q->withTrashed()->select(['id', 'full_name', 'username']),
                'reportedRating' => fn ($q) => $q
                    ->whereHas('user', fn (Builder $uq): Builder => $uq->where('account_status', AccountStatus::Active->value))
                    ->with(['user:id,full_name,username,profile_picture,account_status']),
            ])
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        $summary = [
            'ratings_count' => (clone $ratingsQuery)->count(),
            'feedbacks_count' => (clone $feedbacksQuery)->count(),
            'reports_count' => (clone $reportsQuery)->count(),
        ];

        $meta = null;
        if ($tab === 'ratings') {
            $paginated = $ratingsQuery->paginate($perPage);
            $ratings = $paginated;
            $feedbacks = collect();
            $reports = collect();
            $meta = [
                'current_page' => $paginated->currentPage(),
                'last_page' => $paginated->lastPage(),
                'per_page' => $paginated->perPage(),
                'total' => $paginated->total(),
            ];
        } elseif ($tab === 'feedbacks') {
            $paginated = $feedbacksQuery->paginate($perPage);
            $ratings = collect();
            $feedbacks = $paginated;
            $reports = collect();
            $meta = [
                'current_page' => $paginated->currentPage(),
                'last_page' => $paginated->lastPage(),
                'per_page' => $paginated->perPage(),
                'total' => $paginated->total(),
            ];
        } elseif ($tab === 'reports') {
            $paginated = $reportsQuery->paginate($perPage);
            $ratings = collect();
            $feedbacks = collect();
            $reports = $paginated;
            $meta = [
                'current_page' => $paginated->currentPage(),
                'last_page' => $paginated->lastPage(),
                'per_page' => $paginated->perPage(),
                'total' => $paginated->total(),
            ];
        } else {
            $ratings = $ratingsQuery->limit($perPage)->get();
            $feedbacks = $feedbacksQuery->limit($perPage)->get();
            $reports = $reportsQuery->limit($perPage)->get();
        }

        return [
            'tab' => $tab,
            'summary' => $summary,
            'ratings' => $ratings,
            'feedbacks' => $feedbacks,
            'reports' => $reports,
            'meta' => $meta,
        ];
    }

    /**
     * @param  array{status?: ?string, game_id?: int|string|null, search?: ?string, per_page?: int|string|null}  $filters
     * @return LengthAwarePaginator<int, ContentFeedback>
     */
    public function listEvaluatorFeedbacks(User $evaluator, array $filters): LengthAwarePaginator
    {
        $evaluatorId = (int) $evaluator->id;
        $ownStudioId = DeveloperProfile::withTrashed()
            ->where('user_id', $evaluatorId)
            ->value('id');

        $query = ContentFeedback::query()
            ->where('user_id', '!=', $evaluatorId)
            ->whereHas('game', function (Builder $gameQuery) use ($ownStudioId, $evaluatorId): void {
                if ($ownStudioId !== null) {
                    $gameQuery->where('developer_profile_id', '!=', (int) $ownStudioId);
                }

                $gameQuery->whereDoesntHave('versions', function (Builder $vq) use ($evaluatorId): void {
                    $vq->withTrashed()->whereHas('submissions', function (Builder $sq) use ($evaluatorId): void {
                        $sq->withTrashed()->where('submitted_by', $evaluatorId);
                    });
                });
            })
            ->with([
                'game',
                'gameVersion' => fn ($q) => $q->withTrashed(),
                'indicator.defaultMinAgeCategory',
                'user' => fn ($q) => $q->withTrashed()->select(['id', 'full_name', 'username']),
                'reviewer' => fn ($q) => $q->withTrashed()->select(['id', 'full_name', 'username']),
            ]);

        $status = (string) ($filters['status'] ?? 'pending');
        if ($status !== '' && $status !== 'all') {
            $query->where('status', $status);
        }

        if (! empty($filters['game_id'])) {
            $query->where('game_id', (int) $filters['game_id']);
        }

        if (! empty($filters['search'])) {
            $escaped = str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], (string) $filters['search']);
            $query->where(function (Builder $q) use ($escaped): void {
                $q->where('description', 'like', "%{$escaped}%")
                    ->orWhereHas('game', fn (Builder $gq): Builder => $gq->where('title', 'like', "%{$escaped}%"));
            });
        }

        $perPage = min(30, max(1, (int) ($filters['per_page'] ?? 15)));

        return $query
            ->orderByRaw("CASE WHEN status = 'pending' THEN 0 WHEN status = 'reviewed' THEN 1 ELSE 2 END ASC")
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($perPage);
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    public function updateEvaluatorFeedbackStatus(int $feedbackId, User $evaluator, array $validated): ContentFeedback
    {
        $lookup = ContentFeedback::query()->select(['id', 'game_id'])->find($feedbackId);
        if (! $lookup instanceof ContentFeedback) {
            throw new HttpResponseException(response()->json([
                'message' => 'Content feedback not found.',
                'code' => 'CONTENT_FEEDBACK_NOT_FOUND',
            ], Response::HTTP_NOT_FOUND));
        }

        $gameId = (int) $lookup->game_id;
        $evaluatorId = (int) $evaluator->id;

        /** @var array{feedback: ContentFeedback, reporterId: int, gameTitle: string, newStatus: ContentFeedbackStatus} $txResult */
        $txResult = DB::transaction(function () use ($feedbackId, $gameId, $evaluatorId, $validated): array {
            $lockedGame = Game::withTrashed()
                ->with(['developerProfile' => fn ($q) => $q->withTrashed()])
                ->whereKey($gameId)
                ->lockForUpdate()
                ->first();

            $lockedEvaluator = $this->communityRatingService->lockActiveVerifiedUserOrFail($evaluatorId);
            if (! $lockedEvaluator->hasRole('evaluator')) {
                throw new HttpResponseException(response()->json([
                    'message' => 'Only Evaluators may review community content feedback.',
                    'code' => 'FORBIDDEN',
                ], Response::HTTP_FORBIDDEN));
            }

            $lockedFeedback = ContentFeedback::query()
                ->whereKey($feedbackId)
                ->lockForUpdate()
                ->first();

            if (! $lockedFeedback instanceof ContentFeedback || ! $lockedGame instanceof Game) {
                throw new HttpResponseException(response()->json([
                    'message' => 'Content feedback not found.',
                    'code' => 'CONTENT_FEEDBACK_NOT_FOUND',
                ], Response::HTTP_NOT_FOUND));
            }

            $isSelfFeedback = (int) $lockedFeedback->user_id === (int) $lockedEvaluator->id;
            $isOwnStudio = $lockedGame->developerProfile !== null
                && (int) $lockedGame->developerProfile->user_id === (int) $lockedEvaluator->id;
            $isSubmitter = Submission::withTrashed()
                ->whereHas('gameVersion', fn (Builder $vq): Builder => $vq->withTrashed()->where('game_id', $lockedGame->id))
                ->where('submitted_by', $lockedEvaluator->id)
                ->exists();

            if ($isSelfFeedback || $isOwnStudio || $isSubmitter) {
                throw new HttpResponseException(response()->json([
                    'message' => 'Evaluators cannot review feedback on their own games or self-authored feedback (RULE-06).',
                    'code' => 'COI_SELF_REVIEW_FORBIDDEN',
                ], Response::HTTP_FORBIDDEN));
            }

            $currentStatus = $lockedFeedback->status;
            $nextStatus = ContentFeedbackStatus::from((string) $validated['status']);

            if ($currentStatus->isTerminal()) {
                throw new HttpResponseException(response()->json([
                    'message' => 'Content feedback is already in a final status and cannot be modified.',
                    'code' => 'FEEDBACK_ALREADY_CLOSED',
                ], Response::HTTP_CONFLICT));
            }

            if (! $currentStatus->canTransitionTo($nextStatus)) {
                throw new HttpResponseException(response()->json([
                    'message' => "Cannot transition content feedback from {$currentStatus->value} to {$nextStatus->value}.",
                    'code' => 'INVALID_STATUS_TRANSITION',
                ], Response::HTTP_CONFLICT));
            }

            $oldValues = [
                'status' => $currentStatus->value,
                'reviewed_by' => $lockedFeedback->reviewed_by,
                'resolution_notes' => $lockedFeedback->resolution_notes,
            ];

            $notes = $validated['resolution_notes'] ?? $lockedFeedback->resolution_notes;

            $lockedFeedback->forceFill([
                'status' => $nextStatus,
                'reviewed_by' => $lockedEvaluator->id,
                'reviewed_at' => now(),
                'resolution_notes' => $notes,
            ])->save();

            $this->auditLogService->record(
                action: 'content_feedback.reviewed',
                auditable: $lockedFeedback,
                actor: $lockedEvaluator,
                oldValues: $oldValues,
                newValues: [
                    'status' => $nextStatus->value,
                    'reviewed_by' => $lockedEvaluator->id,
                    'resolution_notes' => $notes,
                ],
            );

            return [
                'feedback' => $lockedFeedback,
                'reporterId' => (int) $lockedFeedback->user_id,
                'gameTitle' => $lockedGame->title,
                'newStatus' => $nextStatus,
            ];
        });

        $feedback = $txResult['feedback'];
        DB::afterCommit(function () use ($feedback, $txResult): void {
            $statusLabel = match ($txResult['newStatus']) {
                ContentFeedbackStatus::Reviewed => 'sedang ditinjau Evaluator',
                ContentFeedbackStatus::Actioned => 'telah ditindaklanjuti Evaluator',
                ContentFeedbackStatus::Dismissed => 'ditutup oleh Evaluator',
                default => $txResult['newStatus']->value,
            };

            $this->notificationService->notifyAccountIfEligible(
                userId: $txResult['reporterId'],
                eventType: 'content_feedback_updated',
                title: "Pembaruan Masukan Konten — {$txResult['gameTitle']}",
                body: "Masukan konten Anda {$statusLabel}.",
                actionUrl: '/dashboard',
                metadata: [
                    'content_feedback_id' => $feedback->id,
                    'status' => $txResult['newStatus']->value,
                ],
            );
        });

        return $feedback->load([
            'game' => fn ($q) => $q->withTrashed(),
            'gameVersion' => fn ($q) => $q->withTrashed(),
            'indicator.defaultMinAgeCategory',
            'user' => fn ($q) => $q->withTrashed()->select(['id', 'full_name', 'username']),
            'reviewer' => fn ($q) => $q->withTrashed()->select(['id', 'full_name', 'username']),
        ]);
    }

    private function lockVisiblePublicGameOrFail(int $gameId): Game
    {
        $lockedGame = Game::query()
            ->with('developerProfile:id,user_id')
            ->whereKey($gameId)
            ->lockForUpdate()
            ->first();

        $stillVisible = $lockedGame instanceof Game
            && $this->publicCatalogService->applyPublicVisibilityScope(Game::query())
                ->whereKey($gameId)
                ->exists();

        if (! $stillVisible || ! $lockedGame instanceof Game) {
            throw new HttpResponseException(response()->json([
                'message' => 'Public game not found.',
                'code' => 'PUBLIC_GAME_NOT_FOUND',
            ], Response::HTTP_NOT_FOUND));
        }

        return $lockedGame;
    }
}
