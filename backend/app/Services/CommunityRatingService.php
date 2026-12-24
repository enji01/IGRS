<?php

namespace App\Services;

use App\Enums\AccountStatus;
use App\Enums\CommunityReportTargetType;
use App\Models\CommunityRating;
use App\Models\CommunityReport;
use App\Models\Evaluation;
use App\Models\Game;
use App\Models\RatingDecision;
use App\Models\Submission;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Handles public community rating aggregation, review pagination, and RULE-06 COI-guarded upserts/soft-deletes.
 */
class CommunityRatingService
{
    public function __construct(
        private readonly PublicCatalogService $publicCatalogService,
        private readonly AuditLogService $auditLogService,
    ) {}

    /**
     * @return array{
     *     total_ratings: int,
     *     overall_average: ?float,
     *     aspects: array{gameplay: ?float, visuals: ?float, audio: ?float, story: ?float, value: ?float},
     *     distribution: array<string, int>
     * }
     */
    public function getSummaryForGame(int $gameId): array
    {
        $row = CommunityRating::query()
            ->join('users', 'users.id', '=', 'community_ratings.user_id')
            ->where('community_ratings.game_id', $gameId)
            ->whereNull('users.deleted_at')
            ->where('users.account_status', AccountStatus::Active->value)
            ->selectRaw(
                'COUNT(*) AS total_ratings,
                AVG(community_ratings.overall_rating) AS avg_overall,
                AVG(community_ratings.gameplay_rating) AS avg_gameplay,
                AVG(community_ratings.visuals_rating) AS avg_visuals,
                AVG(community_ratings.audio_rating) AS avg_audio,
                AVG(community_ratings.story_rating) AS avg_story,
                AVG(community_ratings.value_rating) AS avg_value,
                COALESCE(SUM(CASE WHEN ROUND(community_ratings.overall_rating) = 5 THEN 1 ELSE 0 END), 0) AS star_5,
                COALESCE(SUM(CASE WHEN ROUND(community_ratings.overall_rating) = 4 THEN 1 ELSE 0 END), 0) AS star_4,
                COALESCE(SUM(CASE WHEN ROUND(community_ratings.overall_rating) = 3 THEN 1 ELSE 0 END), 0) AS star_3,
                COALESCE(SUM(CASE WHEN ROUND(community_ratings.overall_rating) = 2 THEN 1 ELSE 0 END), 0) AS star_2,
                COALESCE(SUM(CASE WHEN ROUND(community_ratings.overall_rating) = 1 THEN 1 ELSE 0 END), 0) AS star_1',
            )
            ->first();

        $total = (int) ($row?->total_ratings ?? 0);

        /** @var array<string, int> $distribution */
        $distribution = [
            '5' => (int) ($row?->star_5 ?? 0),
            '4' => (int) ($row?->star_4 ?? 0),
            '3' => (int) ($row?->star_3 ?? 0),
            '2' => (int) ($row?->star_2 ?? 0),
            '1' => (int) ($row?->star_1 ?? 0),
        ];

        return [
            'total_ratings' => $total,
            'overall_average' => $total > 0 ? round((float) $row->avg_overall, 2) : null,
            'aspects' => [
                'gameplay' => $total > 0 ? round((float) $row->avg_gameplay, 2) : null,
                'visuals' => $total > 0 ? round((float) $row->avg_visuals, 2) : null,
                'audio' => $total > 0 ? round((float) $row->avg_audio, 2) : null,
                'story' => $total > 0 ? round((float) $row->avg_story, 2) : null,
                'value' => $total > 0 ? round((float) $row->avg_value, 2) : null,
            ],
            'distribution' => $distribution,
        ];
    }

    /**
     * @param  array{sort?: ?string, has_review?: ?bool, per_page?: int|string|null}  $filters
     * @return LengthAwarePaginator<int, CommunityRating>
     */
    public function listPublicReviews(string $slug, array $filters): LengthAwarePaginator
    {
        $game = $this->publicCatalogService->findVisiblePublicGameBySlugOrFail($slug);

        $query = CommunityRating::query()
            ->where('game_id', $game->id)
            ->whereHas('user', function (Builder $userQuery): void {
                $userQuery->where('account_status', AccountStatus::Active->value);
            })
            ->with('user:id,full_name,username,profile_picture,account_status');

        if (! empty($filters['has_review'])) {
            $query->whereNotNull('review_body');
        }

        $sort = (string) ($filters['sort'] ?? 'latest');
        match ($sort) {
            'highest' => $query->orderByDesc('overall_rating')->orderByDesc('id'),
            'lowest' => $query->orderBy('overall_rating')->orderByDesc('id'),
            default => $query->orderByDesc('created_at')->orderByDesc('id'),
        };

        $perPage = min(20, max(1, (int) ($filters['per_page'] ?? 10)));

        return $query->paginate($perPage);
    }

    /**
     * @return array{can_rate: bool, conflict_code: ?string, conflict_reason: ?string, rating: ?CommunityRating}
     */
    public function getEligibilityForUser(string $slug, User $actor): array
    {
        $game = $this->publicCatalogService->findVisiblePublicGameBySlugOrFail($slug);
        $actor->loadMissing(['roles:id,slug']);

        $conflict = $this->evaluateEligibilityConflict($game, $actor);

        $rating = CommunityRating::query()
            ->where('game_id', $game->id)
            ->where('user_id', $actor->id)
            ->with('user:id,full_name,username,profile_picture,account_status')
            ->first();

        if ($conflict === null && ! $rating instanceof CommunityRating) {
            $trashedRatingId = CommunityRating::onlyTrashed()
                ->where('game_id', $game->id)
                ->where('user_id', $actor->id)
                ->value('id');

            if ($trashedRatingId !== null && $this->wasRatingRemovedByModerator((int) $trashedRatingId)) {
                $conflict = [
                    'code' => 'MODERATED_RATING_RESTORE_FORBIDDEN',
                    'message' => 'Your review on this game was removed by a moderator and cannot be restored.',
                ];
            }
        }

        return [
            'can_rate' => $conflict === null,
            'conflict_code' => $conflict['code'] ?? null,
            'conflict_reason' => $conflict['message'] ?? null,
            'rating' => $rating,
        ];
    }

    /**
     * @param  array<string, mixed>  $validated
     * @return array{
     *     rating: CommunityRating,
     *     summary: array{
     *         total_ratings: int,
     *         overall_average: ?float,
     *         aspects: array{gameplay: ?float, visuals: ?float, audio: ?float, story: ?float, value: ?float},
     *         distribution: array<string, int>
     *     }
     * }
     */
    public function upsertRating(string $slug, User $actor, array $validated): array
    {
        $visibleGame = $this->publicCatalogService->findVisiblePublicGameBySlugOrFail($slug);
        $gameId = (int) $visibleGame->id;
        $userId = (int) $actor->id;

        return DB::transaction(function () use ($gameId, $userId, $validated): array {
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

            $lockedUser = $this->lockActiveVerifiedUserOrFail($userId);

            $conflict = $this->evaluateEligibilityConflict($lockedGame, $lockedUser);
            if ($conflict !== null) {
                throw new HttpResponseException(response()->json([
                    'message' => $conflict['message'],
                    'code' => $conflict['code'],
                ], Response::HTTP_FORBIDDEN));
            }

            $g = (int) $validated['gameplay_rating'];
            $v = (int) $validated['visuals_rating'];
            $a = (int) $validated['audio_rating'];
            $s = (int) $validated['story_rating'];
            $val = (int) $validated['value_rating'];
            $overall = round(($g + $v + $a + $s + $val) / 5, 2);

            $rating = CommunityRating::withTrashed()
                ->where('game_id', $lockedGame->id)
                ->where('user_id', $lockedUser->id)
                ->lockForUpdate()
                ->first();

            if ($rating instanceof CommunityRating) {
                $wasTrashed = $rating->trashed();
                if ($wasTrashed && $this->wasRatingRemovedByModerator((int) $rating->id)) {
                    throw new HttpResponseException(response()->json([
                        'message' => 'Your review on this game was removed by a moderator and cannot be restored.',
                        'code' => 'MODERATED_RATING_RESTORE_FORBIDDEN',
                    ], Response::HTTP_FORBIDDEN));
                }

                $oldValues = [
                    'gameplay_rating' => $rating->gameplay_rating,
                    'visuals_rating' => $rating->visuals_rating,
                    'audio_rating' => $rating->audio_rating,
                    'story_rating' => $rating->story_rating,
                    'value_rating' => $rating->value_rating,
                    'overall_rating' => $rating->overall_rating,
                    'review_title' => $rating->review_title,
                    'deleted_at' => $rating->deleted_at?->toIso8601String(),
                ];

                if ($wasTrashed) {
                    $rating->restore();
                }

                $rating->forceFill([
                    'gameplay_rating' => $g,
                    'visuals_rating' => $v,
                    'audio_rating' => $a,
                    'story_rating' => $s,
                    'value_rating' => $val,
                    'overall_rating' => $overall,
                    'review_title' => $validated['review_title'] ?? null,
                    'review_body' => $validated['review_body'] ?? null,
                ])->save();

                $this->auditLogService->record(
                    action: 'community_rating.updated',
                    auditable: $rating,
                    actor: $lockedUser,
                    oldValues: $oldValues,
                    newValues: [
                        'gameplay_rating' => $g,
                        'visuals_rating' => $v,
                        'audio_rating' => $a,
                        'story_rating' => $s,
                        'value_rating' => $val,
                        'overall_rating' => $overall,
                        'review_title' => $rating->review_title,
                        'deleted_at' => null,
                    ],
                );
            } else {
                $rating = new CommunityRating;
                $rating->forceFill([
                    'game_id' => $lockedGame->id,
                    'user_id' => $lockedUser->id,
                    'gameplay_rating' => $g,
                    'visuals_rating' => $v,
                    'audio_rating' => $a,
                    'story_rating' => $s,
                    'value_rating' => $val,
                    'overall_rating' => $overall,
                    'review_title' => $validated['review_title'] ?? null,
                    'review_body' => $validated['review_body'] ?? null,
                ])->save();

                $this->auditLogService->record(
                    action: 'community_rating.created',
                    auditable: $rating,
                    actor: $lockedUser,
                    oldValues: [],
                    newValues: [
                        'game_id' => $lockedGame->id,
                        'overall_rating' => $overall,
                        'review_title' => $rating->review_title,
                    ],
                );
            }

            $rating->load('user:id,full_name,username,profile_picture,account_status');

            return [
                'rating' => $rating,
                'summary' => $this->getSummaryForGame($lockedGame->id),
            ];
        });
    }

    /**
     * @return array{
     *     total_ratings: int,
     *     overall_average: ?float,
     *     aspects: array{gameplay: ?float, visuals: ?float, audio: ?float, story: ?float, value: ?float},
     *     distribution: array<string, int>
     * }
     */
    public function deleteRating(string $slug, User $actor): array
    {
        $visibleGame = $this->publicCatalogService->findVisiblePublicGameBySlugOrFail($slug);
        $gameId = (int) $visibleGame->id;
        $userId = (int) $actor->id;

        return DB::transaction(function () use ($gameId, $userId): array {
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

            $lockedUser = $this->lockActiveVerifiedUserOrFail($userId);

            $conflict = $this->evaluateEligibilityConflict($lockedGame, $lockedUser);
            if ($conflict !== null) {
                throw new HttpResponseException(response()->json([
                    'message' => $conflict['message'],
                    'code' => $conflict['code'],
                ], Response::HTTP_FORBIDDEN));
            }

            $rating = CommunityRating::query()
                ->where('game_id', $lockedGame->id)
                ->where('user_id', $lockedUser->id)
                ->lockForUpdate()
                ->first();

            if (! $rating instanceof CommunityRating) {
                throw new HttpResponseException(response()->json([
                    'message' => 'Community rating not found.',
                    'code' => 'COMMUNITY_RATING_NOT_FOUND',
                ], Response::HTTP_NOT_FOUND));
            }

            $oldValues = [
                'overall_rating' => $rating->overall_rating,
                'review_title' => $rating->review_title,
                'deleted_at' => null,
            ];

            $rating->delete();

            $this->auditLogService->record(
                action: 'community_rating.deleted',
                auditable: $rating,
                actor: $lockedUser,
                oldValues: $oldValues,
                newValues: [
                    'deleted_at' => $rating->deleted_at?->toIso8601String(),
                ],
            );

            return $this->getSummaryForGame($lockedGame->id);
        });
    }

    public function lockActiveVerifiedUserOrFail(int $userId): User
    {
        $lockedUser = User::withTrashed()
            ->with('roles:id,slug')
            ->whereKey($userId)
            ->lockForUpdate()
            ->first();

        if (
            ! $lockedUser instanceof User
            || $lockedUser->trashed()
            || $lockedUser->account_status !== AccountStatus::Active
            || $lockedUser->email_verified_at === null
        ) {
            throw new HttpResponseException(response()->json([
                'message' => 'Account must be active and verified to perform this community action.',
                'code' => 'ACCOUNT_UNAVAILABLE',
            ], Response::HTTP_FORBIDDEN));
        }

        return $lockedUser;
    }

    private function wasRatingRemovedByModerator(int $ratingId): bool
    {
        return CommunityReport::query()
            ->where('target_type', CommunityReportTargetType::CommunityRating->value)
            ->where('target_id', $ratingId)
            ->where('action_taken', 'review_removed')
            ->exists();
    }

    /**
     * Evaluate RULE-06 role & conflict-of-interest boundaries deterministically across ratings and feedback.
     *
     * @return ?array{code: string, message: string}
     */
    public function resolveGameInteractionConflict(
        Game $game,
        User $actor,
        string $context = 'rating',
    ): ?array {
        return $this->evaluateEligibilityConflict($game, $actor, $context);
    }

    /**
     * @return ?array{code: string, message: string}
     */
    private function evaluateEligibilityConflict(
        Game $game,
        User $actor,
        string $context = 'rating',
    ): ?array {
        $isFeedback = $context === 'feedback';

        if (! $actor->hasRole('player')) {
            return [
                'code' => 'PLAYER_ROLE_REQUIRED',
                'message' => $isFeedback
                    ? 'Only accounts with the Player role may submit community content feedback.'
                    : 'Only accounts with the Player role may submit community ratings.',
            ];
        }

        $isStudioOwner = $game->developerProfile !== null
            && (int) $game->developerProfile->user_id === (int) $actor->id;

        $isSubmitter = Submission::withTrashed()
            ->whereHas('gameVersion', function (Builder $versionQuery) use ($game): void {
                $versionQuery->withTrashed()->where('game_id', $game->id);
            })
            ->where('submitted_by', $actor->id)
            ->exists();

        if ($isStudioOwner || $isSubmitter) {
            return [
                'code' => $isFeedback ? 'COI_SELF_FEEDBACK_FORBIDDEN' : 'COI_SELF_RATING_FORBIDDEN',
                'message' => $isFeedback
                    ? 'Developers cannot submit community content feedback on their own studio games (RULE-06).'
                    : 'Developers cannot rate or review their own studio games (RULE-06).',
            ];
        }

        $hasEvaluationHistory = Evaluation::query()
            ->where('evaluator_id', $actor->id)
            ->whereHas('submission', function (Builder $submissionQuery) use ($game): void {
                $submissionQuery->withTrashed()->whereHas('gameVersion', function (Builder $versionQuery) use ($game): void {
                    $versionQuery->withTrashed()->where('game_id', $game->id);
                });
            })
            ->exists();

        $hasDecisionHistory = RatingDecision::query()
            ->where('decided_by', $actor->id)
            ->whereHas('submission', function (Builder $submissionQuery) use ($game): void {
                $submissionQuery->withTrashed()->whereHas('gameVersion', function (Builder $versionQuery) use ($game): void {
                    $versionQuery->withTrashed()->where('game_id', $game->id);
                });
            })
            ->exists();

        if ($hasEvaluationHistory || $hasDecisionHistory) {
            return [
                'code' => 'COI_EVALUATOR_CONFLICT_FORBIDDEN',
                'message' => $isFeedback
                    ? 'Evaluators cannot submit community content feedback on games they evaluated (RULE-06).'
                    : 'Evaluators cannot submit community ratings on games they evaluated (RULE-06).',
            ];
        }

        return null;
    }
}
