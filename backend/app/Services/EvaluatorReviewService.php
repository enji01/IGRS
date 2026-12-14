<?php

namespace App\Services;

use App\Enums\AccountStatus;
use App\Enums\ContentSeverity;
use App\Enums\SubmissionStatus;
use App\Models\AiResult;
use App\Models\ClassificationCategory;
use App\Models\ClassificationIndicator;
use App\Models\DeveloperProfile;
use App\Models\Evaluation;
use App\Models\EvaluationDetail;
use App\Models\Game;
use App\Models\GameVersion;
use App\Models\RatingDecision;
use App\Models\Submission;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

/**
 * Orchestrates Evaluator Queue queries, manual assessment persistence, and append-only IGRS decisions.
 */
class EvaluatorReviewService
{
    public function __construct(
        private readonly SubmissionStateMachine $stateMachine,
        private readonly AuditLogService $auditLogService,
        private readonly InAppNotificationService $inAppNotificationService,
    ) {}

    /**
     * @param  array<string, mixed>  $filters
     */
    public function listQueue(User $evaluator, array $filters = []): LengthAwarePaginator
    {
        $statusFilter = Str::lower(trim((string) ($filters['status'] ?? 'active')));
        $search = trim((string) ($filters['search'] ?? ''));
        $perPage = min(max((int) ($filters['per_page'] ?? 15), 1), 50);

        $ownStudioId = DeveloperProfile::withTrashed()
            ->where('user_id', $evaluator->id)
            ->value('id');

        $query = Submission::query()
            ->with([
                'gameVersion.game' => fn ($q) => $q->with([
                    'developerProfile' => fn ($dp) => $dp->withTrashed(),
                    'officialAgeCategory',
                ]),
                'aiResult',
                'evaluation.evaluator:id,full_name,username',
            ])
            ->where('submissions.status', '!=', SubmissionStatus::Draft->value)
            ->where('submissions.submitted_by', '!=', $evaluator->id)
            ->whereHas('gameVersion', function ($versionQuery) use ($ownStudioId): void {
                $versionQuery->whereNull('game_versions.deleted_at')
                    ->whereHas('game', function ($gameQuery) use ($ownStudioId): void {
                        $gameQuery->whereNull('games.deleted_at')
                            ->when(
                                $ownStudioId !== null,
                                fn ($q) => $q->where('games.developer_profile_id', '!=', $ownStudioId),
                            );
                    });
            });

        if ($statusFilter === 'active' || $statusFilter === '') {
            $query->whereIn('submissions.status', [
                SubmissionStatus::WaitingForReview->value,
                SubmissionStatus::AiUnavailable->value,
                SubmissionStatus::UnderEvaluation->value,
            ]);
        } elseif ($statusFilter !== 'all') {
            $query->where('submissions.status', $statusFilter);
        }

        if ($search !== '') {
            $escaped = strtr($search, [
                '\\' => '\\\\',
                '%' => '\\%',
                '_' => '\\_',
            ]);
            $pattern = "%{$escaped}%";

            $query->whereHas('gameVersion.game', function ($gameQuery) use ($pattern): void {
                $gameQuery->where('games.title', 'like', $pattern)
                    ->orWhereHas('developerProfile', function ($studioQuery) use ($pattern): void {
                        $studioQuery->withTrashed()->where('developer_profiles.studio_name', 'like', $pattern);
                    });
            });
        }

        return $query
            ->orderByRaw('COALESCE(submissions.submitted_at, submissions.created_at) ASC')
            ->orderBy('submissions.id')
            ->paginate($perPage);
    }

    /**
     * @return array{
     *     submission: Submission,
     *     evaluation: ?Evaluation,
     *     decision_history: Collection<int, RatingDecision>,
     *     categories: Collection<int, ClassificationCategory>,
     *     indicators: Collection<int, ClassificationIndicator>
     * }
     */
    public function getWorkbenchBundle(Submission $submission): array
    {
        $this->assertParentNotDeleted($submission);

        $loadedSubmission = $this->loadSubmissionForWorkbench($submission);
        $gameId = (int) $loadedSubmission->gameVersion->game_id;

        $decisionHistory = RatingDecision::query()
            ->with([
                'submission.gameVersion' => fn ($q) => $q->withTrashed()->select(['id', 'game_id', 'version_number']),
                'decider:id,full_name,username',
                'ageCategory',
            ])
            ->whereHas('submission.gameVersion', function ($query) use ($gameId): void {
                $query->withTrashed()->where('game_versions.game_id', $gameId);
            })
            ->orderByDesc('decided_at')
            ->orderByDesc('id')
            ->get();

        $categories = ClassificationCategory::query()
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->get();

        $indicators = ClassificationIndicator::query()
            ->with('defaultMinAgeCategory')
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->get();

        return [
            'submission' => $loadedSubmission,
            'evaluation' => $loadedSubmission->evaluation,
            'decision_history' => $decisionHistory,
            'categories' => $categories,
            'indicators' => $indicators,
        ];
    }

    public function startEvaluation(User $evaluator, Submission $submission): Submission
    {
        $this->assertParentNotDeleted($submission);
        $targetVersionId = (int) $submission->game_version_id;
        $gameId = (int) $submission->gameVersion->game_id;

        return DB::transaction(function () use ($evaluator, $submission, $targetVersionId, $gameId): Submission {
            // Canonical top-down lock hierarchy: Game -> GameVersion (ORDER BY id) -> Submission -> Evaluation -> User
            $lockedGame = Game::query()->whereKey($gameId)->lockForUpdate()->first();
            $lockedVersion = GameVersion::query()->where('game_id', $gameId)->whereKey($targetVersionId)->lockForUpdate()->first();
            $lockedSubmission = Submission::query()->whereKey($submission->id)->lockForUpdate()->first();
            $lockedEvaluation = $lockedSubmission instanceof Submission
                ? Evaluation::query()->where('submission_id', $lockedSubmission->id)->lockForUpdate()->first()
                : null;
            $lockedEvaluator = User::query()->whereKey($evaluator->id)->with('roles')->lockForUpdate()->firstOrFail();

            if (! $lockedSubmission instanceof Submission || ! $lockedVersion instanceof GameVersion || ! $lockedGame instanceof Game) {
                $this->abortJson(
                    status: Response::HTTP_NOT_FOUND,
                    message: 'The parent game or version for this submission no longer exists.',
                    code: 'SUBMISSION_PARENT_NOT_FOUND',
                );
            }

            $this->assertActiveEvaluatorAndNoConflict($lockedEvaluator, $lockedSubmission, $lockedGame);

            if ($lockedSubmission->status === SubmissionStatus::UnderEvaluation) {
                if (
                    $lockedEvaluation instanceof Evaluation
                    && (int) $lockedEvaluation->evaluator_id === (int) $lockedEvaluator->id
                ) {
                    return $this->loadSubmissionForWorkbench($lockedSubmission);
                }

                $this->abortJson(
                    status: Response::HTTP_CONFLICT,
                    message: 'This submission is already claimed for evaluation by another evaluator.',
                    code: 'EVALUATION_CLAIMED_BY_OTHER',
                );
            }

            $previousStatus = $lockedSubmission->status;
            $this->stateMachine->assertTransition($previousStatus, SubmissionStatus::UnderEvaluation);

            if (! $lockedEvaluation instanceof Evaluation) {
                $lockedEvaluation = new Evaluation;
            }

            $lockedEvaluation->forceFill([
                'submission_id' => $lockedSubmission->id,
                'evaluator_id' => $lockedEvaluator->id,
                'started_at' => $lockedEvaluation->started_at ?? now(),
                'completed_at' => null,
            ])->save();

            $lockedSubmission->status = SubmissionStatus::UnderEvaluation;
            $lockedSubmission->save();

            $this->auditLogService->record(
                action: 'evaluator.evaluation_started',
                auditable: $lockedSubmission,
                actor: $lockedEvaluator,
                oldValues: ['status' => $previousStatus->value],
                newValues: [
                    'status' => SubmissionStatus::UnderEvaluation->value,
                    'evaluation_id' => $lockedEvaluation->id,
                ],
            );

            return $this->loadSubmissionForWorkbench($lockedSubmission);
        });
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    public function saveAssessment(User $evaluator, Submission $submission, array $validated): Evaluation
    {
        $this->assertParentNotDeleted($submission);
        $targetVersionId = (int) $submission->game_version_id;
        $gameId = (int) $submission->gameVersion->game_id;

        return DB::transaction(function () use ($evaluator, $submission, $validated, $targetVersionId, $gameId): Evaluation {
            // Canonical top-down lock hierarchy: Game -> GameVersion -> Submission -> Evaluation -> User
            $lockedGame = Game::query()->whereKey($gameId)->lockForUpdate()->first();
            $lockedVersion = GameVersion::query()->where('game_id', $gameId)->whereKey($targetVersionId)->lockForUpdate()->first();
            $lockedSubmission = Submission::query()->whereKey($submission->id)->lockForUpdate()->first();
            $lockedEvaluation = $lockedSubmission instanceof Submission
                ? Evaluation::query()->where('submission_id', $lockedSubmission->id)->lockForUpdate()->first()
                : null;
            $lockedEvaluator = User::query()->whereKey($evaluator->id)->with('roles')->lockForUpdate()->firstOrFail();

            if (! $lockedSubmission instanceof Submission || ! $lockedVersion instanceof GameVersion || ! $lockedGame instanceof Game) {
                $this->abortJson(
                    status: Response::HTTP_NOT_FOUND,
                    message: 'The parent game or version for this submission no longer exists.',
                    code: 'SUBMISSION_PARENT_NOT_FOUND',
                );
            }

            $this->assertActiveEvaluatorAndNoConflict($lockedEvaluator, $lockedSubmission, $lockedGame);

            if ($lockedSubmission->status !== SubmissionStatus::UnderEvaluation || ! $lockedEvaluation instanceof Evaluation) {
                $this->abortJson(
                    status: Response::HTTP_CONFLICT,
                    message: 'Submission must be claimed under evaluation before saving assessment details.',
                    code: 'SUBMISSION_NOT_UNDER_EVALUATION',
                );
            }

            if ((int) $lockedEvaluation->evaluator_id !== (int) $lockedEvaluator->id) {
                $this->abortJson(
                    status: Response::HTTP_CONFLICT,
                    message: 'This submission is currently claimed by another evaluator.',
                    code: 'EVALUATION_CLAIMED_BY_OTHER',
                );
            }

            $lockedEvaluation->forceFill([
                'recommended_category_id' => $validated['recommended_category_id'] ?? null,
                'assessment_summary' => $validated['assessment_summary'] ?? null,
            ])->save();

            // Full-sync evaluation details matching content_declarations behavior
            EvaluationDetail::query()->where('evaluation_id', $lockedEvaluation->id)->delete();

            foreach ($validated['details'] as $item) {
                $isPresent = (bool) $item['is_present'];
                $severity = $isPresent ? (string) $item['severity'] : ContentSeverity::None->value;

                $detail = new EvaluationDetail;
                $detail->forceFill([
                    'evaluation_id' => $lockedEvaluation->id,
                    'indicator_id' => (int) $item['indicator_id'],
                    'is_present' => $isPresent,
                    'severity' => $severity,
                    'evaluator_notes' => $item['evaluator_notes'] ?? null,
                ])->save();
            }

            $this->auditLogService->record(
                action: 'evaluator.assessment_saved',
                auditable: $lockedSubmission,
                actor: $lockedEvaluator,
                newValues: [
                    'evaluation_id' => $lockedEvaluation->id,
                    'recommended_category_id' => $lockedEvaluation->recommended_category_id,
                    'indicator_count' => count($validated['details']),
                ],
            );

            return $lockedEvaluation->fresh()->load([
                'evaluator:id,full_name,username',
                'recommendedCategory',
                'details' => fn ($q) => $q->orderBy('indicator_id'),
                'details.indicator.defaultMinAgeCategory',
            ]);
        });
    }

    /**
     * @param  array<string, mixed>  $validated
     * @return array{submission: Submission, evaluation: Evaluation, decision: RatingDecision}
     */
    public function storeDecision(User $evaluator, Submission $submission, array $validated): array
    {
        $this->assertParentNotDeleted($submission);
        $targetVersionId = (int) $submission->game_version_id;
        $gameId = (int) $submission->gameVersion->game_id;

        return DB::transaction(function () use ($evaluator, $submission, $validated, $targetVersionId, $gameId): array {
            // Canonical top-down lock hierarchy:
            // Game -> GameVersion (target + published siblings ORDER BY id ASC) -> Submission -> Evaluation -> User
            $lockedGame = Game::query()->whereKey($gameId)->lockForUpdate()->first();

            $lockedVersions = GameVersion::query()
                ->where('game_id', $gameId)
                ->where(function ($q) use ($targetVersionId): void {
                    $q->whereKey($targetVersionId)
                        ->orWhere('is_published_version', true);
                })
                ->orderBy('id')
                ->lockForUpdate()
                ->get()
                ->keyBy('id');

            /** @var GameVersion|null $lockedVersion */
            $lockedVersion = $lockedVersions->get($targetVersionId);
            $lockedSubmission = Submission::query()->whereKey($submission->id)->lockForUpdate()->first();
            $lockedEvaluation = $lockedSubmission instanceof Submission
                ? Evaluation::query()->where('submission_id', $lockedSubmission->id)->lockForUpdate()->first()
                : null;
            $lockedEvaluator = User::query()->whereKey($evaluator->id)->with('roles')->lockForUpdate()->firstOrFail();

            if (! $lockedSubmission instanceof Submission || ! $lockedVersion instanceof GameVersion || ! $lockedGame instanceof Game) {
                $this->abortJson(
                    status: Response::HTTP_NOT_FOUND,
                    message: 'The parent game or version for this submission no longer exists.',
                    code: 'SUBMISSION_PARENT_NOT_FOUND',
                );
            }

            $this->assertActiveEvaluatorAndNoConflict($lockedEvaluator, $lockedSubmission, $lockedGame);

            if ($lockedSubmission->status !== SubmissionStatus::UnderEvaluation || ! $lockedEvaluation instanceof Evaluation) {
                $this->abortJson(
                    status: Response::HTTP_CONFLICT,
                    message: 'Submission must be under evaluation before recording an official decision.',
                    code: 'INVALID_STATUS_TRANSITION',
                );
            }

            if ((int) $lockedEvaluation->evaluator_id !== (int) $lockedEvaluator->id) {
                $this->abortJson(
                    status: Response::HTTP_CONFLICT,
                    message: 'Only the evaluator who claimed this submission may submit the official decision.',
                    code: 'EVALUATION_CLAIMED_BY_OTHER',
                );
            }

            $decisionType = (string) $validated['decision'];
            $targetStatus = match ($decisionType) {
                'approved' => SubmissionStatus::Approved,
                'revision_required' => SubmissionStatus::RevisionRequired,
                'rejected' => SubmissionStatus::Rejected,
            };

            $this->stateMachine->assertTransition($lockedSubmission->status, $targetStatus);

            $ageCategory = null;
            $aiAgreed = null;

            if ($decisionType === 'approved') {
                $this->assertCompleteEvaluationDetails($lockedEvaluation);

                $ageCategory = ClassificationCategory::query()
                    ->whereKey((int) $validated['age_category_id'])
                    ->where('is_active', true)
                    ->first();

                if (! $ageCategory instanceof ClassificationCategory) {
                    throw ValidationException::withMessages([
                        'age_category_id' => ['Selected official IGRS age category is missing or inactive.'],
                    ]);
                }

                // RULE-02 & RULE-03: Assign official category and swap published version without altering release_status
                $lockedGame->forceFill([
                    'official_age_category_id' => $ageCategory->id,
                ])->save();

                foreach ($lockedVersions as $versionRow) {
                    if ((int) $versionRow->id !== (int) $lockedVersion->id && $versionRow->is_published_version) {
                        $versionRow->forceFill(['is_published_version' => false])->save();
                    }
                }

                $lockedVersion->forceFill([
                    'is_published_version' => true,
                    'published_at' => now(),
                ])->save();

                $aiResult = AiResult::query()->where('submission_id', $lockedSubmission->id)->first();
                if (
                    $aiResult instanceof AiResult
                    && $aiResult->status === 'completed'
                    && $aiResult->recommended_category_id !== null
                ) {
                    $aiAgreed = (int) $aiResult->recommended_category_id === (int) $ageCategory->id;
                }
            }

            $previousStatus = $lockedSubmission->status;
            $lockedSubmission->status = $targetStatus;
            $lockedSubmission->save();

            $lockedEvaluation->forceFill([
                'completed_at' => now(),
            ])->save();

            $ratingDecision = new RatingDecision;
            $ratingDecision->forceFill([
                'submission_id' => $lockedSubmission->id,
                'evaluation_id' => $lockedEvaluation->id,
                'decided_by' => $lockedEvaluator->id,
                'decision' => $decisionType,
                'age_category_id' => $ageCategory?->id,
                'decision_reason' => (string) $validated['decision_reason'],
                'ai_agreed' => $aiAgreed,
                'decided_at' => now(),
            ])->save();

            $this->auditLogService->record(
                action: 'evaluator.decision_submitted',
                auditable: $lockedSubmission,
                actor: $lockedEvaluator,
                oldValues: ['status' => $previousStatus->value],
                newValues: [
                    'status' => $targetStatus->value,
                    'decision' => $decisionType,
                    'age_category_code' => $ageCategory?->code,
                    'rating_decision_id' => $ratingDecision->id,
                    'ai_agreed' => $aiAgreed,
                ],
            );

            $loadedSubmission = $this->loadSubmissionForWorkbench($lockedSubmission);
            $targetSubId = (int) $lockedSubmission->id;
            $gameTitle = (string) $lockedGame->title;
            $ageCode = $ageCategory?->code;

            DB::afterCommit(function () use ($targetSubId, $gameTitle, $decisionType, $ageCode): void {
                [$title, $body] = match ($decisionType) {
                    'approved' => [
                        "Klasifikasi Resmi Diterbitkan — {$gameTitle}",
                        $ageCode !== null
                            ? "Pengajuan disetujui dengan kategori resmi IGRS {$ageCode}."
                            : 'Pengajuan telah disetujui Evaluator.',
                    ],
                    'revision_required' => [
                        "Permintaan Revisi Evaluasi — {$gameTitle}",
                        'Evaluator meminta perbaikan aset atau deklarasi konten sebelum klasifikasi dapat diterbitkan.',
                    ],
                    default => [
                        "Keputusan Evaluasi: Ditolak — {$gameTitle}",
                        'Pengajuan ditolak oleh Evaluator. Periksa catatan keputusan resmi pada Tracker Pengajuan.',
                    ],
                };

                $this->inAppNotificationService->notifySubmissionDeveloperOwner(
                    submissionId: $targetSubId,
                    eventType: "decision_{$decisionType}",
                    title: $title,
                    body: $body,
                    actionUrl: "/developer/submissions/{$targetSubId}",
                    metadata: [
                        'submission_id' => $targetSubId,
                        'decision' => $decisionType,
                        'age_category_code' => $ageCode,
                    ],
                );
            });

            return [
                'submission' => $loadedSubmission,
                'evaluation' => $loadedSubmission->evaluation,
                'decision' => $ratingDecision->load([
                    'submission.gameVersion:id,game_id,version_number',
                    'decider:id,full_name,username',
                    'ageCategory',
                ]),
            ];
        });
    }

    public function assertParentNotDeleted(Submission $submission): void
    {
        $submission->loadMissing(['gameVersion.game']);

        if ($submission->gameVersion === null || $submission->gameVersion->game === null) {
            $this->abortJson(
                status: Response::HTTP_NOT_FOUND,
                message: 'The parent game or version for this submission no longer exists.',
                code: 'SUBMISSION_PARENT_NOT_FOUND',
            );
        }
    }

    private function loadSubmissionForWorkbench(Submission $submission): Submission
    {
        return $submission->fresh()->load([
            'gameVersion.game.genres' => fn ($q) => $q->orderBy('name'),
            'gameVersion.game.platforms' => fn ($q) => $q->orderBy('name'),
            'gameVersion.game.officialAgeCategory',
            'gameVersion.game.developerProfile' => fn ($q) => $q->withTrashed(),
            'assets' => fn ($q) => $q->orderBy('sort_order')->orderBy('id'),
            'contentDeclaration.details.indicator.defaultMinAgeCategory',
            'aiResult',
            'evaluation.evaluator:id,full_name,username',
            'evaluation.recommendedCategory',
            'evaluation.details' => fn ($q) => $q->orderBy('indicator_id'),
            'evaluation.details.indicator.defaultMinAgeCategory',
        ]);
    }

    private function assertActiveEvaluatorAndNoConflict(
        User $evaluator,
        Submission $submission,
        Game $game,
    ): void {
        if (
            $evaluator->account_status !== AccountStatus::Active
            || ! $evaluator->hasVerifiedEmail()
            || ! $evaluator->hasRole('evaluator')
        ) {
            $this->abortJson(
                status: Response::HTTP_FORBIDDEN,
                message: 'Active verified evaluator privileges are required.',
                code: 'EVALUATOR_ROLE_REQUIRED',
            );
        }

        $studioId = DeveloperProfile::withTrashed()
            ->where('user_id', $evaluator->id)
            ->value('id');

        if (
            (int) $submission->submitted_by === (int) $evaluator->id
            || ($studioId !== null && (int) $game->developer_profile_id === (int) $studioId)
        ) {
            $this->abortJson(
                status: Response::HTTP_FORBIDDEN,
                message: 'Evaluators cannot review or classify games submitted by themselves or their own studio.',
                code: 'SELF_EVALUATION_FORBIDDEN',
            );
        }
    }

    private function assertCompleteEvaluationDetails(Evaluation $evaluation): void
    {
        $activeIndicatorIds = ClassificationIndicator::query()
            ->where('is_active', true)
            ->pluck('id')
            ->map(fn ($id): int => (int) $id)
            ->all();

        $details = EvaluationDetail::query()
            ->where('evaluation_id', $evaluation->id)
            ->get();

        $coveredIds = $details
            ->pluck('indicator_id')
            ->map(fn ($id): int => (int) $id)
            ->all();

        if (array_diff($activeIndicatorIds, $coveredIds) !== []) {
            throw ValidationException::withMessages([
                'evaluation' => ['Manual assessment must evaluate all active IGRS indicators before approving a game rating.'],
            ]);
        }

        foreach ($details as $detail) {
            if ($detail->is_present && $detail->severity === ContentSeverity::None) {
                throw ValidationException::withMessages([
                    'evaluation' => ['Evaluation indicator details contain an invalid present flag with severity "none".'],
                ]);
            }
        }
    }

    private function abortJson(int $status, string $message, string $code): never
    {
        throw new HttpResponseException(response()->json([
            'message' => $message,
            'code' => $code,
        ], $status));
    }
}
