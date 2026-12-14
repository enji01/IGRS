<?php

namespace App\Services;

use App\Enums\AccountStatus;
use App\Enums\AssetType;
use App\Enums\AssetVisibility;
use App\Enums\ContentSeverity;
use App\Enums\DeveloperVerificationStatus;
use App\Enums\GameReleaseStatus;
use App\Enums\SubmissionStatus;
use App\Enums\VersionUpdateType;
use App\Jobs\AnalyzeSubmissionJob;
use App\Models\AiJobLog;
use App\Models\AiResult;
use App\Models\AuditLog;
use App\Models\ClassificationIndicator;
use App\Models\ContentDeclaration;
use App\Models\DeclarationDetail;
use App\Models\DeveloperProfile;
use App\Models\Evaluation;
use App\Models\Game;
use App\Models\GameAsset;
use App\Models\GameVersion;
use App\Models\Genre;
use App\Models\Platform;
use App\Models\RatingDecision;
use App\Models\Submission;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * Orchestrates game drafts, private asset quotas, content declarations, hard draft deletion, and atomic submissions.
 */
class GameSubmissionService
{
    private const MAX_SLUG_LENGTH = 220;

    /**
     * @var array<string, int>
     */
    private const ASSET_QUOTAS = [
        AssetType::Cover->value => 1,
        AssetType::Screenshot->value => 10,
        AssetType::GameplayVideo->value => 2,
        AssetType::StoryVideo->value => 2,
        AssetType::Trailer->value => 2,
        AssetType::Document->value => 3,
        AssetType::Audio->value => 3,
    ];

    public function __construct(
        private readonly SubmissionStateMachine $stateMachine,
        private readonly PrivateAssetStorageService $assetStorageService,
        private readonly AuditLogService $auditLogService,
        private readonly InAppNotificationService $inAppNotificationService,
    ) {}

    /**
     * @return array{
     *     genres: Collection<int, Genre>,
     *     platforms: Collection<int, Platform>,
     *     classification_indicators: Collection<int, ClassificationIndicator>
     * }
     */
    public function getTaxonomies(): array
    {
        return [
            'genres' => Genre::query()->orderBy('name')->get(),
            'platforms' => Platform::query()->orderBy('name')->get(),
            'classification_indicators' => ClassificationIndicator::query()
                ->where('is_active', true)
                ->with('defaultMinAgeCategory')
                ->orderBy('sort_order')
                ->get(),
        ];
    }

    public function listDeveloperGames(User $user, ?SubmissionStatus $status = null, int $perPage = 15): LengthAwarePaginator
    {
        $user->loadMissing('developerProfile');
        $profile = $user->developerProfile;

        if (! $profile instanceof DeveloperProfile || $profile->trashed()) {
            return Game::query()->whereRaw('1 = 0')->paginate($perPage);
        }

        $query = Game::query()
            ->where('developer_profile_id', $profile->id)
            ->with([
                'officialAgeCategory',
                'genres' => fn ($q) => $q->orderBy('name'),
                'platforms' => fn ($q) => $q->orderBy('name'),
                'versions' => fn ($q) => $q->latest('id')->with([
                    'submissions' => fn ($sq) => $sq->latest('id')->withCount('assets'),
                ]),
            ])
            ->orderByDesc('updated_at')
            ->orderByDesc('id');

        if ($status !== null) {
            $query->whereExists(function ($sub) use ($status): void {
                $sub->selectRaw('1')
                    ->from('submissions')
                    ->join('game_versions', 'game_versions.id', '=', 'submissions.game_version_id')
                    ->whereColumn('game_versions.game_id', 'games.id')
                    ->whereNull('game_versions.deleted_at')
                    ->whereNull('submissions.deleted_at')
                    ->whereRaw('submissions.id = (SELECT MAX(s2.id) FROM submissions s2 INNER JOIN game_versions gv2 ON gv2.id = s2.game_version_id WHERE gv2.game_id = games.id AND gv2.deleted_at IS NULL AND s2.deleted_at IS NULL)')
                    ->where('submissions.status', $status->value);
            });
        }

        return $query->paginate($perPage);
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    public function createDraft(User $user, array $validated): Submission
    {
        return DB::transaction(function () use ($user, $validated): Submission {
            $user->loadMissing('developerProfile');
            $profile = $user->developerProfile;

            if (! $profile instanceof DeveloperProfile || $profile->trashed()) {
                $this->abortJson(
                    status: Response::HTTP_FORBIDDEN,
                    message: 'A registered developer studio profile is required to create a game draft.',
                    code: 'DEVELOPER_PROFILE_REQUIRED',
                );
            }

            $game = $this->createGameWithSlugRetry($profile->id, $validated);

            $game->genres()->sync($validated['genre_ids']);
            $game->platforms()->sync($validated['platform_ids']);

            $version = new GameVersion;
            $version->game_id = $game->id;
            $version->version_number = $validated['version_number'] ?? '1.0.0';
            $version->update_type = VersionUpdateType::InitialRelease;
            $version->changelog = $validated['changelog'] ?? null;
            $version->is_published_version = false;
            $version->save();

            $submission = new Submission;
            $submission->game_version_id = $version->id;
            $submission->submitted_by = $user->id;
            $submission->attempt_number = 1;
            $submission->status = SubmissionStatus::Draft;
            $submission->save();

            $this->auditLogService->record(
                action: 'developer.draft_created',
                auditable: $submission,
                actor: $user,
                newValues: [
                    'game_id' => $game->id,
                    'game_version_id' => $version->id,
                    'title' => $game->title,
                    'version_number' => $version->version_number,
                    'status' => $submission->status->value,
                ],
            );

            return $this->loadFullSubmission($submission);
        });
    }

    public function getGameDetailForDeveloper(Game $game): Game
    {
        return $game->load([
            'officialAgeCategory',
            'genres' => fn ($q) => $q->orderBy('name'),
            'platforms' => fn ($q) => $q->orderBy('name'),
            'versions' => fn ($q) => $q->latest('id')->with([
                'submissions' => fn ($sq) => $sq
                    ->latest('id')
                    ->withCount('assets')
                    ->with([
                        'aiResult',
                        'evaluation.evaluator:id,full_name,username',
                        'ratingDecisions' => fn ($dq) => $dq
                            ->with(['ageCategory', 'decider:id,full_name,username'])
                            ->orderByDesc('decided_at')
                            ->orderByDesc('id'),
                    ]),
            ]),
        ]);
    }

    /**
     * @return array{
     *     submission: Submission,
     *     ai_result: ?AiResult,
     *     latest_ai_job: ?AiJobLog,
     *     decision_history: Collection<int, RatingDecision>,
     *     audit_timeline: Collection<int, AuditLog>
     * }
     */
    public function getSubmissionTrackerBundle(Submission $submission): array
    {
        $loadedSubmission = $submission->fresh()->load([
            'gameVersion.game.officialAgeCategory',
            'gameVersion.game.genres' => fn ($q) => $q->orderBy('name'),
            'gameVersion.game.platforms' => fn ($q) => $q->orderBy('name'),
            'assets' => fn ($q) => $q->orderBy('sort_order')->orderBy('id'),
            'contentDeclaration.details.indicator.defaultMinAgeCategory',
        ]);

        $aiResult = AiResult::query()
            ->where('submission_id', $submission->id)
            ->first();

        $latestAiJob = AiJobLog::query()
            ->where('submission_id', $submission->id)
            ->orderByDesc('id')
            ->first();

        $decisionHistory = RatingDecision::query()
            ->with([
                'submission:id,game_version_id,attempt_number',
                'submission.gameVersion' => fn ($q) => $q->withTrashed()->select(['id', 'game_id', 'version_number']),
                'decider:id,full_name,username',
                'ageCategory',
            ])
            ->whereHas('submission', function ($query) use ($loadedSubmission): void {
                $query->withTrashed()->where('game_version_id', $loadedSubmission->game_version_id);
            })
            ->orderByDesc('decided_at')
            ->orderByDesc('id')
            ->get();

        $auditTimeline = AuditLog::query()
            ->where('auditable_type', $submission->getMorphClass())
            ->where('auditable_id', $submission->id)
            ->orderBy('created_at')
            ->orderBy('id')
            ->get(['id', 'action', 'actor_type', 'created_at']);

        return [
            'submission' => $loadedSubmission,
            'ai_result' => $aiResult,
            'latest_ai_job' => $latestAiJob,
            'decision_history' => $decisionHistory,
            'audit_timeline' => $auditTimeline,
        ];
    }

    /**
     * @return array{
     *     studio_profile: ?DeveloperProfile,
     *     profile_archived: bool,
     *     counts: array{
     *         total_games: int,
     *         draft_count: int,
     *         in_review_count: int,
     *         revision_required_count: int,
     *         approved_count: int,
     *         rejected_count: int,
     *         released_count: int
     *     },
     *     recent_submissions: Collection<int, Game>,
     *     unread_notifications_count: int
     * }
     */
    public function getDeveloperDashboard(User $user): array
    {
        $profile = DeveloperProfile::withTrashed()
            ->where('user_id', $user->id)
            ->first();

        $unreadCount = $this->inAppNotificationService->unreadCountForUser($user);
        $zeroCounts = [
            'total_games' => 0,
            'draft_count' => 0,
            'in_review_count' => 0,
            'revision_required_count' => 0,
            'approved_count' => 0,
            'rejected_count' => 0,
            'released_count' => 0,
        ];

        if (! $profile instanceof DeveloperProfile || $profile->trashed()) {
            return [
                'studio_profile' => null,
                'profile_archived' => $profile instanceof DeveloperProfile && $profile->trashed(),
                'counts' => $zeroCounts,
                'recent_submissions' => new Collection,
                'unread_notifications_count' => $unreadCount,
            ];
        }

        $gameSummaries = Game::query()
            ->where('developer_profile_id', $profile->id)
            ->select(['id', 'release_status'])
            ->selectSub(function ($sub): void {
                $sub->from('submissions')
                    ->join('game_versions', 'game_versions.id', '=', 'submissions.game_version_id')
                    ->whereColumn('game_versions.game_id', 'games.id')
                    ->whereNull('game_versions.deleted_at')
                    ->whereNull('submissions.deleted_at')
                    ->orderByDesc('submissions.id')
                    ->limit(1)
                    ->select('submissions.status');
            }, 'latest_status')
            ->get();

        $inReviewStatuses = [
            SubmissionStatus::Submitted->value,
            SubmissionStatus::Validation->value,
            SubmissionStatus::AiAnalysis->value,
            SubmissionStatus::WaitingForReview->value,
            SubmissionStatus::AiUnavailable->value,
            SubmissionStatus::UnderEvaluation->value,
        ];

        $counts = [
            'total_games' => $gameSummaries->count(),
            'draft_count' => 0,
            'in_review_count' => 0,
            'revision_required_count' => 0,
            'approved_count' => 0,
            'rejected_count' => 0,
            'released_count' => 0,
        ];

        foreach ($gameSummaries as $row) {
            $releaseStatus = $row->release_status instanceof GameReleaseStatus
                ? $row->release_status->value
                : (string) $row->release_status;
            if ($releaseStatus === GameReleaseStatus::Released->value) {
                $counts['released_count']++;
            }

            $latestStatus = (string) ($row->latest_status ?? '');
            if ($latestStatus === SubmissionStatus::Draft->value) {
                $counts['draft_count']++;
            } elseif (in_array($latestStatus, $inReviewStatuses, true)) {
                $counts['in_review_count']++;
            } elseif ($latestStatus === SubmissionStatus::RevisionRequired->value) {
                $counts['revision_required_count']++;
            } elseif ($latestStatus === SubmissionStatus::Approved->value) {
                $counts['approved_count']++;
            } elseif ($latestStatus === SubmissionStatus::Rejected->value) {
                $counts['rejected_count']++;
            }
        }

        $recentSubmissions = Game::query()
            ->where('developer_profile_id', $profile->id)
            ->with([
                'officialAgeCategory',
                'genres' => fn ($q) => $q->orderBy('name'),
                'platforms' => fn ($q) => $q->orderBy('name'),
                'versions' => fn ($q) => $q->latest('id')->with([
                    'submissions' => fn ($sq) => $sq->latest('id')->withCount('assets'),
                ]),
            ])
            ->orderByDesc('updated_at')
            ->orderByDesc('id')
            ->limit(5)
            ->get();

        return [
            'studio_profile' => $profile,
            'profile_archived' => false,
            'counts' => $counts,
            'recent_submissions' => $recentSubmissions,
            'unread_notifications_count' => $unreadCount,
        ];
    }

    public function loadFullSubmission(Submission $submission): Submission
    {
        return $submission->load([
            'gameVersion.game.genres' => fn ($q) => $q->orderBy('name'),
            'gameVersion.game.platforms' => fn ($q) => $q->orderBy('name'),
            'assets' => fn ($q) => $q->orderBy('sort_order')->orderBy('id'),
            'contentDeclaration.details.indicator.defaultMinAgeCategory',
        ]);
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    public function updateDraft(User $user, Submission $submission, array $validated): Submission
    {
        $context = $this->resolveSubmissionContextOrFail($submission);

        return DB::transaction(function () use ($user, $submission, $validated, $context): Submission {
            // Canonical top-down lock order: Game -> GameVersion -> Submission
            $lockedGame = Game::query()->whereKey($context['game_id'])->lockForUpdate()->first();
            $lockedVersion = GameVersion::query()->where('game_id', $context['game_id'])->whereKey($context['version_id'])->lockForUpdate()->first();
            $lockedSubmission = Submission::query()->whereKey($submission->id)->lockForUpdate()->first();

            if (! $lockedGame instanceof Game || ! $lockedVersion instanceof GameVersion || ! $lockedSubmission instanceof Submission) {
                $this->abortJson(
                    status: Response::HTTP_NOT_FOUND,
                    message: 'The parent game or version for this submission no longer exists.',
                    code: 'SUBMISSION_PARENT_NOT_FOUND',
                );
            }

            if ($lockedSubmission->status !== SubmissionStatus::Draft) {
                $this->abortJson(
                    status: Response::HTTP_CONFLICT,
                    message: 'Only draft submissions may be modified.',
                    code: 'SUBMISSION_LOCKED',
                );
            }

            if (array_key_exists('title', $validated) && $validated['title'] !== $lockedGame->title) {
                $isPublishedOrReleased = $lockedGame->release_status === GameReleaseStatus::Released
                    || GameVersion::query()->where('game_id', $lockedGame->id)->where('is_published_version', true)->exists();

                if ($isPublishedOrReleased) {
                    $this->abortJson(
                        status: Response::HTTP_CONFLICT,
                        message: 'Game title and public slug cannot be altered once a version is published or released.',
                        code: 'PUBLISHED_GAME_TITLE_LOCKED',
                    );
                }
            }

            $oldValues = [];
            $newValues = [];

            foreach (['title', 'description', 'publisher_name', 'game_mode', 'primary_language'] as $field) {
                if (array_key_exists($field, $validated) && $lockedGame->{$field} !== $validated[$field]) {
                    $oldValues[$field] = $lockedGame->{$field};
                    $newValues[$field] = $validated[$field];
                    $lockedGame->{$field} = $validated[$field];
                }
            }

            if (array_key_exists('title', $newValues)) {
                $lockedGame->slug = $this->generateUniqueSlug($lockedGame->title, $lockedGame->id);
            }

            if ($lockedGame->isDirty()) {
                $lockedGame->save();
            }

            if (array_key_exists('genre_ids', $validated)) {
                $previousGenres = $lockedGame->genres()->orderBy('genres.id')->pluck('genres.id')->all();
                $nextGenres = collect($validated['genre_ids'])->map(fn ($id): int => (int) $id)->sort()->values()->all();
                if ($previousGenres !== $nextGenres) {
                    $oldValues['genre_ids'] = $previousGenres;
                    $newValues['genre_ids'] = $nextGenres;
                    $lockedGame->genres()->sync($nextGenres);
                }
            }

            if (array_key_exists('platform_ids', $validated)) {
                $previousPlatforms = $lockedGame->platforms()->orderBy('platforms.id')->pluck('platforms.id')->all();
                $nextPlatforms = collect($validated['platform_ids'])->map(fn ($id): int => (int) $id)->sort()->values()->all();
                if ($previousPlatforms !== $nextPlatforms) {
                    $oldValues['platform_ids'] = $previousPlatforms;
                    $newValues['platform_ids'] = $nextPlatforms;
                    $lockedGame->platforms()->sync($nextPlatforms);
                }
            }

            foreach (['version_number', 'changelog'] as $versionField) {
                if (array_key_exists($versionField, $validated) && $lockedVersion->{$versionField} !== $validated[$versionField]) {
                    $oldValues[$versionField] = $lockedVersion->{$versionField};
                    $newValues[$versionField] = $validated[$versionField];
                    $lockedVersion->{$versionField} = $validated[$versionField];
                }
            }

            if (array_key_exists('version_number', $newValues)) {
                $duplicateVersion = GameVersion::withTrashed()
                    ->where('game_id', $lockedGame->id)
                    ->where('version_number', $lockedVersion->version_number)
                    ->whereKeyNot($lockedVersion->id)
                    ->exists();

                if ($duplicateVersion) {
                    throw ValidationException::withMessages([
                        'version_number' => ['This version number already exists for this game.'],
                    ]);
                }
            }

            if ($lockedVersion->isDirty()) {
                $lockedVersion->save();
            }

            if ($newValues !== []) {
                $this->auditLogService->record(
                    action: 'developer.draft_updated',
                    auditable: $lockedSubmission,
                    actor: $user,
                    oldValues: $oldValues,
                    newValues: $newValues,
                );
            }

            return $this->loadFullSubmission($lockedSubmission);
        });
    }

    public function uploadAsset(
        User $user,
        Submission $submission,
        UploadedFile $file,
        AssetType $assetType,
        int $sortOrder = 0,
    ): GameAsset {
        $context = $this->resolveSubmissionContextOrFail($submission);
        $this->assertDraftUploadQuotaAvailable($submission->id, $assetType);

        $stored = $this->assetStorageService->store($submission, $file);

        try {
            return DB::transaction(function () use ($user, $submission, $assetType, $sortOrder, $stored, $context): GameAsset {
                Game::query()->whereKey($context['game_id'])->lockForUpdate()->firstOrFail();
                GameVersion::query()->whereKey($context['version_id'])->lockForUpdate()->firstOrFail();
                $lockedSubmission = Submission::query()->whereKey($submission->id)->lockForUpdate()->firstOrFail();

                if ($lockedSubmission->status !== SubmissionStatus::Draft) {
                    $this->abortJson(
                        status: Response::HTTP_CONFLICT,
                        message: 'Assets can only be uploaded while the submission is a draft.',
                        code: 'SUBMISSION_LOCKED',
                    );
                }

                $quotaLimit = self::ASSET_QUOTAS[$assetType->value] ?? 1;
                $existingCount = GameAsset::query()
                    ->where('submission_id', $lockedSubmission->id)
                    ->where('asset_type', $assetType)
                    ->count();

                if ($existingCount >= $quotaLimit) {
                    $this->abortJson(
                        status: Response::HTTP_CONFLICT,
                        message: sprintf('Maximum asset quota (%d) reached for type [%s].', $quotaLimit, $assetType->value),
                        code: 'ASSET_LIMIT_REACHED',
                    );
                }

                $asset = new GameAsset;
                $asset->submission_id = $lockedSubmission->id;
                $asset->uploaded_by = $user->id;
                $asset->asset_type = $assetType;
                $asset->visibility = AssetVisibility::Private;
                $asset->storage_disk = $stored['storage_disk'];
                $asset->storage_key = $stored['storage_key'];
                $asset->original_filename = $stored['original_filename'];
                $asset->mime_type = $stored['mime_type'];
                $asset->file_size_bytes = $stored['file_size_bytes'];
                $asset->sort_order = $sortOrder;
                $asset->save();

                $this->auditLogService->record(
                    action: 'developer.asset_uploaded',
                    auditable: $asset,
                    actor: $user,
                    newValues: [
                        'submission_id' => $lockedSubmission->id,
                        'asset_type' => $asset->asset_type->value,
                        'mime_type' => $asset->mime_type,
                        'file_size_bytes' => $asset->file_size_bytes,
                    ],
                );

                return $asset;
            });
        } catch (Throwable $exception) {
            $this->safeDeleteFile($stored['storage_disk'], $stored['storage_key']);

            throw $exception;
        }
    }

    public function deleteAsset(User $user, Submission $submission, GameAsset $gameAsset): void
    {
        if ((int) $gameAsset->submission_id !== (int) $submission->id) {
            $this->abortJson(
                status: Response::HTTP_NOT_FOUND,
                message: 'Asset not found for this submission.',
                code: 'ASSET_NOT_FOUND',
            );
        }

        $context = $this->resolveSubmissionContextOrFail($submission);

        DB::transaction(function () use ($user, $submission, $gameAsset, $context): void {
            Game::query()->whereKey($context['game_id'])->lockForUpdate()->firstOrFail();
            GameVersion::query()->whereKey($context['version_id'])->lockForUpdate()->firstOrFail();
            $lockedSubmission = Submission::query()->whereKey($submission->id)->lockForUpdate()->firstOrFail();

            if ($lockedSubmission->status !== SubmissionStatus::Draft) {
                $this->abortJson(
                    status: Response::HTTP_CONFLICT,
                    message: 'Assets can only be deleted while the submission is a draft.',
                    code: 'SUBMISSION_LOCKED',
                );
            }

            $lockedAsset = GameAsset::withTrashed()
                ->whereKey($gameAsset->id)
                ->where('submission_id', $lockedSubmission->id)
                ->lockForUpdate()
                ->first();

            if (! $lockedAsset instanceof GameAsset) {
                $this->abortJson(
                    status: Response::HTTP_NOT_FOUND,
                    message: 'Asset not found for this submission.',
                    code: 'ASSET_NOT_FOUND',
                );
            }

            $disk = $lockedAsset->storage_disk ?: 'private';
            $key = $lockedAsset->storage_key;

            $this->auditLogService->record(
                action: 'developer.asset_deleted',
                auditable: $lockedAsset,
                actor: $user,
                oldValues: [
                    'submission_id' => $lockedSubmission->id,
                    'asset_type' => $lockedAsset->asset_type->value,
                    'original_filename' => $lockedAsset->original_filename,
                    'storage_key' => $lockedAsset->storage_key,
                ],
            );

            $lockedAsset->forceDelete();

            DB::afterCommit(fn () => $this->safeDeleteFile($disk, $key));
        });
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    public function upsertDeclaration(User $user, Submission $submission, array $validated): ContentDeclaration
    {
        $context = $this->resolveSubmissionContextOrFail($submission);

        return DB::transaction(function () use ($user, $submission, $validated, $context): ContentDeclaration {
            Game::query()->whereKey($context['game_id'])->lockForUpdate()->firstOrFail();
            GameVersion::query()->whereKey($context['version_id'])->lockForUpdate()->firstOrFail();
            $lockedSubmission = Submission::query()->whereKey($submission->id)->lockForUpdate()->firstOrFail();

            if ($lockedSubmission->status !== SubmissionStatus::Draft) {
                $this->abortJson(
                    status: Response::HTTP_CONFLICT,
                    message: 'Content declaration can only be updated while the submission is a draft.',
                    code: 'SUBMISSION_LOCKED',
                );
            }

            $declaration = ContentDeclaration::query()
                ->where('submission_id', $lockedSubmission->id)
                ->lockForUpdate()
                ->first();

            $oldConfirmed = $declaration instanceof ContentDeclaration
                ? (bool) $declaration->confirmed_accurate
                : null;

            if (! $declaration instanceof ContentDeclaration) {
                $declaration = new ContentDeclaration;
                $declaration->submission_id = $lockedSubmission->id;
            }

            $confirmedAccurate = (bool) $validated['confirmed_accurate'];
            $declaration->declared_by = $user->id;
            $declaration->additional_notes = $validated['additional_notes'] ?? null;
            $declaration->confirmed_accurate = $confirmedAccurate;
            $declaration->declared_at = $confirmedAccurate ? now() : null;
            $declaration->save();

            /** @var list<array<string, mixed>> $detailsPayload */
            $detailsPayload = $validated['details'];
            $incomingIndicatorIds = collect($detailsPayload)
                ->pluck('indicator_id')
                ->map(fn ($id): int => (int) $id)
                ->values()
                ->all();

            // True full sync: remove previously saved indicators omitted from the current payload.
            DeclarationDetail::query()
                ->where('content_declaration_id', $declaration->id)
                ->whereNotIn('indicator_id', $incomingIndicatorIds)
                ->delete();

            $existingDetails = DeclarationDetail::query()
                ->where('content_declaration_id', $declaration->id)
                ->get()
                ->keyBy('indicator_id');

            $presentCount = 0;
            foreach ($detailsPayload as $item) {
                $indicatorId = (int) $item['indicator_id'];
                $isPresent = (bool) $item['is_present'];
                $severity = $isPresent
                    ? ContentSeverity::from((string) $item['severity'])
                    : ContentSeverity::None;

                if ($isPresent) {
                    $presentCount++;
                }

                $detail = $existingDetails->get($indicatorId) ?? new DeclarationDetail;

                $detail->content_declaration_id = $declaration->id;
                $detail->indicator_id = $indicatorId;
                $detail->is_present = $isPresent;
                $detail->severity = $severity;
                $detail->developer_notes = $item['developer_notes'] ?? null;
                $detail->save();
            }

            $this->auditLogService->record(
                action: 'developer.declaration_saved',
                auditable: $declaration,
                actor: $user,
                oldValues: $oldConfirmed === null ? [] : ['confirmed_accurate' => $oldConfirmed],
                newValues: [
                    'submission_id' => $lockedSubmission->id,
                    'confirmed_accurate' => $confirmedAccurate,
                    'present_indicator_count' => $presentCount,
                ],
            );

            return $declaration->load(['details' => fn ($q) => $q->with('indicator.defaultMinAgeCategory')->orderBy('id')]);
        });
    }

    public function submit(User $user, Submission $submission): Submission
    {
        $context = $this->resolveSubmissionContextOrFail($submission);

        $submitted = DB::transaction(function () use ($user, $submission, $context): Submission {
            // Canonical top-down lock order: Game -> GameVersion (ORDER BY id) -> Submission -> User -> DeveloperProfile
            $lockedGame = Game::query()->whereKey($context['game_id'])->lockForUpdate()->first();
            $lockedVersion = GameVersion::query()->where('game_id', $context['game_id'])->whereKey($context['version_id'])->lockForUpdate()->first();
            $lockedSubmission = Submission::query()->whereKey($submission->id)->lockForUpdate()->first();
            $lockedUser = User::query()->whereKey($user->id)->with('roles')->lockForUpdate()->firstOrFail();
            $lockedProfile = DeveloperProfile::withTrashed()
                ->where('user_id', $lockedUser->id)
                ->lockForUpdate()
                ->first();

            if (! $lockedGame instanceof Game || ! $lockedVersion instanceof GameVersion || ! $lockedSubmission instanceof Submission) {
                $this->abortJson(
                    status: Response::HTTP_NOT_FOUND,
                    message: 'The parent game or version for this submission no longer exists.',
                    code: 'SUBMISSION_PARENT_NOT_FOUND',
                );
            }

            $this->assertVerifiedDeveloperOwner($lockedUser, $lockedProfile, $lockedGame);

            $previousStatus = $lockedSubmission->status;
            $this->stateMachine->assertTransition($previousStatus, SubmissionStatus::Submitted);

            $this->assertMinimumSubmissionCompleteness($lockedGame, $lockedSubmission);

            $isMinorPatch = $lockedVersion->update_type === VersionUpdateType::MinorPatch;
            if ($isMinorPatch) {
                $hasPublishedVersion = GameVersion::query()
                    ->where('game_id', $lockedGame->id)
                    ->where('is_published_version', true)
                    ->exists();

                if ($lockedGame->official_age_category_id === null || ! $hasPublishedVersion) {
                    $this->abortJson(
                        status: Response::HTTP_CONFLICT,
                        message: 'Minor patch submission requires an existing officially classified game version.',
                        code: 'MINOR_PATCH_REQUIRES_APPROVED_VERSION',
                    );
                }
            }

            $lockedSubmission->status = SubmissionStatus::Submitted;
            $lockedSubmission->submitted_at = now();
            $lockedSubmission->save();

            $assetCount = GameAsset::query()->where('submission_id', $lockedSubmission->id)->count();

            $this->auditLogService->record(
                action: 'developer.submission_submitted',
                auditable: $lockedSubmission,
                actor: $lockedUser,
                oldValues: ['status' => $previousStatus->value],
                newValues: [
                    'status' => $lockedSubmission->status->value,
                    'submitted_at' => $lockedSubmission->submitted_at->toIso8601String(),
                    'asset_count' => $assetCount,
                    'update_type' => $lockedVersion->update_type->value,
                ],
            );

            if ($isMinorPatch) {
                $this->stateMachine->assertTransition($lockedSubmission->status, SubmissionStatus::Validation);
                $lockedSubmission->status = SubmissionStatus::Validation;
                $lockedSubmission->save();

                $this->stateMachine->assertTransition($lockedSubmission->status, SubmissionStatus::WaitingForReview);
                $lockedSubmission->status = SubmissionStatus::WaitingForReview;
                $lockedSubmission->save();

                $this->auditLogService->record(
                    action: 'system.minor_patch_fast_tracked',
                    auditable: $lockedSubmission,
                    actor: null,
                    oldValues: ['status' => SubmissionStatus::Submitted->value],
                    newValues: [
                        'status' => SubmissionStatus::WaitingForReview->value,
                        'inherited_category_id' => $lockedGame->official_age_category_id,
                    ],
                    metadata: [
                        'ip_address' => null,
                        'user_agent' => 'igrs-version-router',
                    ],
                );
                $targetSubId = (int) $lockedSubmission->id;
                $gameTitle = (string) $lockedGame->title;
                DB::afterCommit(function () use ($targetSubId, $gameTitle): void {
                    $this->inAppNotificationService->notifyEligibleEvaluatorsForSubmission(
                        submissionId: $targetSubId,
                        eventType: 'minor_patch_ready_for_review',
                        title: "Minor Patch Siap Verifikasi — {$gameTitle}",
                        body: 'Pembaruan Minor Patch telah diteruskan langsung ke antrean verifikasi ringan Evaluator.',
                        actionUrl: "/evaluator/reviews/{$targetSubId}",
                        metadata: ['submission_id' => $targetSubId, 'update_type' => 'minor_patch'],
                    );
                });
            }

            return $this->loadFullSubmission($lockedSubmission);
        });

        if ($submitted->gameVersion?->update_type !== VersionUpdateType::MinorPatch) {
            AnalyzeSubmissionJob::dispatch($submitted->id)->afterCommit();
        }

        return $submitted;
    }

    public function createRevision(User $user, Submission $submission): Submission
    {
        $context = $this->resolveSubmissionContextOrFail($submission);
        /** @var list<array{disk: string, key: string}> $copiedFiles */
        $copiedFiles = [];

        try {
            return DB::transaction(function () use ($user, $submission, $context, &$copiedFiles): Submission {
                $lockedGame = Game::query()->whereKey($context['game_id'])->lockForUpdate()->first();
                $lockedVersion = GameVersion::query()->where('game_id', $context['game_id'])->whereKey($context['version_id'])->lockForUpdate()->first();
                $versionSubmissions = Submission::query()
                    ->where('game_version_id', $context['version_id'])
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get();
                $lockedSubmission = $versionSubmissions->firstWhere('id', $submission->id);
                $lockedUser = User::query()->whereKey($user->id)->with('roles')->lockForUpdate()->firstOrFail();
                $lockedProfile = DeveloperProfile::withTrashed()
                    ->where('user_id', $lockedUser->id)
                    ->lockForUpdate()
                    ->first();

                if (! $lockedGame instanceof Game || ! $lockedVersion instanceof GameVersion || ! $lockedSubmission instanceof Submission) {
                    $this->abortJson(
                        status: Response::HTTP_NOT_FOUND,
                        message: 'The parent game or version for this submission no longer exists.',
                        code: 'SUBMISSION_PARENT_NOT_FOUND',
                    );
                }

                $this->assertVerifiedDeveloperOwner($lockedUser, $lockedProfile, $lockedGame);

                if ($lockedSubmission->status !== SubmissionStatus::RevisionRequired) {
                    $this->abortJson(
                        status: Response::HTTP_CONFLICT,
                        message: 'Revisions can only be created from submissions marked revision_required.',
                        code: 'INVALID_STATUS_TRANSITION',
                    );
                }

                $hasOpenOrDuplicateChild = $versionSubmissions->contains(function (Submission $sibling) use ($lockedSubmission): bool {
                    if ((int) $sibling->parent_submission_id === (int) $lockedSubmission->id) {
                        return true;
                    }

                    return ! in_array($sibling->status, [
                        SubmissionStatus::Approved,
                        SubmissionStatus::Rejected,
                        SubmissionStatus::RevisionRequired,
                    ], true);
                });

                if ($hasOpenOrDuplicateChild) {
                    $this->abortJson(
                        status: Response::HTTP_CONFLICT,
                        message: 'A revision draft or active attempt already exists for this submission version.',
                        code: 'REVISION_ALREADY_EXISTS',
                    );
                }

                $maxAttempt = (int) Submission::withTrashed()
                    ->where('game_version_id', $lockedVersion->id)
                    ->max('attempt_number');

                $revision = new Submission;
                $revision->game_version_id = $lockedVersion->id;
                $revision->parent_submission_id = $lockedSubmission->id;
                $revision->submitted_by = $lockedUser->id;
                $revision->attempt_number = $maxAttempt + 1;
                $revision->status = SubmissionStatus::Draft;
                $revision->save();

                $copiedFiles = array_merge(
                    $copiedFiles,
                    $this->cloneSubmissionAssets($lockedSubmission, $revision, $lockedUser),
                );
                $this->cloneSubmissionDeclaration($lockedSubmission, $revision, $lockedUser);

                $this->auditLogService->record(
                    action: 'developer.revision_created',
                    auditable: $revision,
                    actor: $lockedUser,
                    newValues: [
                        'parent_submission_id' => $lockedSubmission->id,
                        'game_version_id' => $lockedVersion->id,
                        'attempt_number' => $revision->attempt_number,
                    ],
                );

                return $this->loadFullSubmission($revision);
            });
        } catch (Throwable $exception) {
            foreach ($copiedFiles as $file) {
                $this->safeDeleteFile($file['disk'], $file['key']);
            }

            throw $exception;
        }
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    public function createVersion(User $user, Game $game, array $validated): Submission
    {
        /** @var list<array{disk: string, key: string}> $copiedFiles */
        $copiedFiles = [];

        try {
            return DB::transaction(function () use ($user, $game, $validated, &$copiedFiles): Submission {
                $lockedGame = Game::query()->whereKey($game->id)->lockForUpdate()->first();
                if (! $lockedGame instanceof Game) {
                    $this->abortJson(
                        status: Response::HTTP_NOT_FOUND,
                        message: 'Game not found.',
                        code: 'GAME_NOT_FOUND',
                    );
                }

                $lockedVersions = GameVersion::query()
                    ->where('game_id', $lockedGame->id)
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get();

                $versionIds = $lockedVersions->pluck('id')->all();
                $lockedSubmissions = $versionIds !== []
                    ? Submission::query()
                        ->whereIn('game_version_id', $versionIds)
                        ->orderBy('id')
                        ->lockForUpdate()
                        ->get()
                    : new Collection;

                $lockedUser = User::query()->whereKey($user->id)->with('roles')->lockForUpdate()->firstOrFail();
                $lockedProfile = DeveloperProfile::withTrashed()
                    ->where('user_id', $lockedUser->id)
                    ->lockForUpdate()
                    ->first();

                $this->assertVerifiedDeveloperOwner($lockedUser, $lockedProfile, $lockedGame);

                $hasOpenSubmission = $lockedSubmissions->contains(fn (Submission $sub): bool => ! in_array($sub->status, [
                    SubmissionStatus::Approved,
                    SubmissionStatus::Rejected,
                ], true));

                if ($hasOpenSubmission) {
                    $this->abortJson(
                        status: Response::HTTP_CONFLICT,
                        message: 'An active draft, evaluation, or revision submission is already in progress for this game.',
                        code: 'ACTIVE_SUBMISSION_IN_PROGRESS',
                    );
                }

                $updateType = VersionUpdateType::from((string) $validated['update_type']);
                if ($updateType === VersionUpdateType::InitialRelease) {
                    throw ValidationException::withMessages([
                        'update_type' => ['Subsequent versions must use minor_patch or content_update.'],
                    ]);
                }

                $hasPublishedVersion = $lockedVersions->contains(fn (GameVersion $v): bool => (bool) $v->is_published_version);
                if ($updateType === VersionUpdateType::MinorPatch && ($lockedGame->official_age_category_id === null || ! $hasPublishedVersion)) {
                    throw ValidationException::withMessages([
                        'update_type' => ['Minor patch requires an existing approved IGRS version before creation.'],
                    ]);
                }

                $versionNumber = (string) $validated['version_number'];
                $duplicateVersion = GameVersion::withTrashed()
                    ->where('game_id', $lockedGame->id)
                    ->where('version_number', $versionNumber)
                    ->exists();

                if ($duplicateVersion) {
                    throw ValidationException::withMessages([
                        'version_number' => ['This version number already exists for this game.'],
                    ]);
                }

                $newVersion = new GameVersion;
                $newVersion->game_id = $lockedGame->id;
                $newVersion->version_number = $versionNumber;
                $newVersion->update_type = $updateType;
                $newVersion->changelog = (string) $validated['changelog'];
                $newVersion->is_published_version = false;
                $newVersion->published_at = null;
                $newVersion->save();

                $newSubmission = new Submission;
                $newSubmission->game_version_id = $newVersion->id;
                $newSubmission->submitted_by = $lockedUser->id;
                $newSubmission->attempt_number = 1;
                $newSubmission->status = SubmissionStatus::Draft;
                $newSubmission->save();

                if ((bool) ($validated['clone_latest_assets'] ?? true)) {
                    $publishedVersion = $lockedVersions->firstWhere('is_published_version', true);
                    $sourceSubmission = null;
                    if ($publishedVersion instanceof GameVersion) {
                        $sourceSubmission = $lockedSubmissions
                            ->where('game_version_id', $publishedVersion->id)
                            ->where('status', SubmissionStatus::Approved)
                            ->sortByDesc('id')
                            ->first();
                    }
                    $sourceSubmission ??= $lockedSubmissions->sortByDesc('id')->first();

                    if ($sourceSubmission instanceof Submission) {
                        $copiedFiles = array_merge(
                            $copiedFiles,
                            $this->cloneSubmissionAssets($sourceSubmission, $newSubmission, $lockedUser),
                        );
                        $this->cloneSubmissionDeclaration($sourceSubmission, $newSubmission, $lockedUser);
                    }
                }

                $this->auditLogService->record(
                    action: 'developer.version_created',
                    auditable: $newSubmission,
                    actor: $lockedUser,
                    newValues: [
                        'game_id' => $lockedGame->id,
                        'game_version_id' => $newVersion->id,
                        'version_number' => $newVersion->version_number,
                        'update_type' => $newVersion->update_type->value,
                    ],
                );

                return $this->loadFullSubmission($newSubmission);
            });
        } catch (Throwable $exception) {
            foreach ($copiedFiles as $file) {
                $this->safeDeleteFile($file['disk'], $file['key']);
            }

            throw $exception;
        }
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    public function updateReleaseStatus(User $user, Game $game, array $validated): Game
    {
        return DB::transaction(function () use ($user, $game, $validated): Game {
            $lockedGame = Game::query()->whereKey($game->id)->lockForUpdate()->first();
            if (! $lockedGame instanceof Game) {
                $this->abortJson(
                    status: Response::HTTP_NOT_FOUND,
                    message: 'Game not found.',
                    code: 'GAME_NOT_FOUND',
                );
            }

            $hasPublishedVersion = GameVersion::query()
                ->where('game_id', $lockedGame->id)
                ->where('is_published_version', true)
                ->orderBy('id')
                ->lockForUpdate()
                ->exists();

            $lockedUser = User::query()->whereKey($user->id)->with('roles')->lockForUpdate()->firstOrFail();
            $lockedProfile = DeveloperProfile::withTrashed()
                ->where('user_id', $lockedUser->id)
                ->lockForUpdate()
                ->first();

            $this->assertVerifiedDeveloperOwner($lockedUser, $lockedProfile, $lockedGame);

            $targetStatus = GameReleaseStatus::from((string) $validated['release_status']);

            if ($targetStatus === GameReleaseStatus::Released && ($lockedGame->official_age_category_id === null || ! $hasPublishedVersion)) {
                $this->abortJson(
                    status: Response::HTTP_CONFLICT,
                    message: 'Game must have an official IGRS classification and published version before switching to Released.',
                    code: 'GAME_NOT_CLASSIFIED',
                );
            }

            $previousStatus = $lockedGame->release_status;
            $previousReleaseDate = $lockedGame->release_date?->toDateString();

            $lockedGame->release_status = $targetStatus;
            if (array_key_exists('release_date', $validated)) {
                $lockedGame->release_date = $validated['release_date'];
            } elseif ($targetStatus === GameReleaseStatus::Released && $lockedGame->release_date === null) {
                $lockedGame->release_date = now()->toDateString();
            }
            $lockedGame->save();

            $this->auditLogService->record(
                action: 'developer.release_status_updated',
                auditable: $lockedGame,
                actor: $lockedUser,
                oldValues: [
                    'release_status' => $previousStatus->value,
                    'release_date' => $previousReleaseDate,
                ],
                newValues: [
                    'release_status' => $lockedGame->release_status->value,
                    'release_date' => $lockedGame->release_date?->toDateString(),
                ],
            );

            return $lockedGame->fresh()->load([
                'officialAgeCategory',
                'genres' => fn ($q) => $q->orderBy('name'),
                'platforms' => fn ($q) => $q->orderBy('name'),
            ]);
        });
    }

    public function deleteDraft(User $user, Submission $submission): void
    {
        $submission->loadMissing('gameVersion');
        $versionId = (int) ($submission->game_version_id);
        $gameId = (int) ($submission->gameVersion?->game_id ?? 0);

        DB::transaction(function () use ($user, $submission, $versionId, $gameId): void {
            $lockedGame = $gameId > 0
                ? Game::withTrashed()->whereKey($gameId)->lockForUpdate()->first()
                : null;
            $lockedVersion = GameVersion::withTrashed()
                ->whereKey($versionId)
                ->lockForUpdate()
                ->first();
            $lockedSubmission = Submission::query()->whereKey($submission->id)->lockForUpdate()->firstOrFail();

            if (
                $lockedSubmission->status !== SubmissionStatus::Draft
                || Evaluation::query()->where('submission_id', $lockedSubmission->id)->exists()
                || RatingDecision::query()->where('submission_id', $lockedSubmission->id)->exists()
                || Submission::withTrashed()->where('parent_submission_id', $lockedSubmission->id)->exists()
            ) {
                $this->abortJson(
                    status: Response::HTTP_CONFLICT,
                    message: 'Only draft submissions without evaluation records or child revisions may be permanently deleted.',
                    code: 'DRAFT_DELETE_FORBIDDEN',
                );
            }

            $assets = GameAsset::withTrashed()
                ->where('submission_id', $lockedSubmission->id)
                ->lockForUpdate()
                ->get();

            $filesToDelete = $assets->map(fn (GameAsset $asset): array => [
                'disk' => $asset->storage_disk ?: 'private',
                'key' => $asset->storage_key,
            ])->all();

            $this->auditLogService->record(
                action: 'developer.draft_deleted',
                auditable: $lockedSubmission,
                actor: $user,
                oldValues: [
                    'game_id' => $lockedGame?->id,
                    'game_version_id' => $lockedVersion?->id,
                    'title' => $lockedGame?->title,
                    'asset_count' => $assets->count(),
                ],
            );

            $declarationIds = ContentDeclaration::query()
                ->where('submission_id', $lockedSubmission->id)
                ->pluck('id');

            if ($declarationIds->isNotEmpty()) {
                DeclarationDetail::query()->whereIn('content_declaration_id', $declarationIds)->delete();
                ContentDeclaration::query()->whereIn('id', $declarationIds)->delete();
            }

            AiJobLog::query()->where('submission_id', $lockedSubmission->id)->delete();
            AiResult::query()->where('submission_id', $lockedSubmission->id)->delete();
            GameAsset::withTrashed()->where('submission_id', $lockedSubmission->id)->forceDelete();
            $lockedSubmission->forceDelete();

            if ($lockedVersion instanceof GameVersion && $lockedVersion->submissions()->withTrashed()->count() === 0) {
                $lockedVersion->forceDelete();
            }

            if ($lockedGame instanceof Game && $lockedGame->versions()->withTrashed()->count() === 0) {
                $lockedGame->genres()->detach();
                $lockedGame->platforms()->detach();
                $lockedGame->forceDelete();
            }

            DB::afterCommit(function () use ($filesToDelete): void {
                foreach ($filesToDelete as $file) {
                    $this->safeDeleteFile($file['disk'], $file['key']);
                }
            });
        });
    }

    private function assertMinimumSubmissionCompleteness(Game $game, Submission $submission): void
    {
        $errors = [];

        if ($game->genres()->count() < 1) {
            $errors['genre_ids'] = ['At least one genre is required before submission.'];
        }

        if ($game->platforms()->count() < 1) {
            $errors['platform_ids'] = ['At least one platform is required before submission.'];
        }

        $coverCount = GameAsset::query()
            ->where('submission_id', $submission->id)
            ->where('asset_type', AssetType::Cover)
            ->count();

        if ($coverCount < 1) {
            $errors['assets'] = ['At least one cover image is required before submission.'];
        }

        $screenshotCount = GameAsset::query()
            ->where('submission_id', $submission->id)
            ->where('asset_type', AssetType::Screenshot)
            ->count();

        if ($screenshotCount < 1) {
            $errors['screenshots'] = ['At least one screenshot is required before submission.'];
        }

        $declaration = ContentDeclaration::query()
            ->where('submission_id', $submission->id)
            ->with('details')
            ->first();

        if (! $declaration instanceof ContentDeclaration || ! $declaration->confirmed_accurate) {
            $errors['declaration'] = ['A confirmed content declaration is required before submission.'];
        } else {
            $activeIndicatorIds = ClassificationIndicator::query()
                ->where('is_active', true)
                ->pluck('id')
                ->map(fn ($id): int => (int) $id)
                ->all();

            $declaredIds = $declaration->details
                ->pluck('indicator_id')
                ->map(fn ($id): int => (int) $id)
                ->all();

            if (array_diff($activeIndicatorIds, $declaredIds) !== []) {
                $errors['declaration'] = ['Content declaration must cover all active IGRS classification indicators before submission.'];
            }
        }

        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }
    }

    private function generateUniqueSlug(string $title, ?int $ignoreGameId = null): string
    {
        $base = Str::slug($title);
        if ($base === '') {
            $base = 'game';
        }

        $maxBaseLength = self::MAX_SLUG_LENGTH - 12;
        $truncatedBase = mb_substr($base, 0, $maxBaseLength);
        $candidate = $truncatedBase;
        $suffix = 2;

        while ($this->slugExists($candidate, $ignoreGameId)) {
            $candidate = mb_substr($truncatedBase, 0, self::MAX_SLUG_LENGTH - strlen("-{$suffix}"))."-{$suffix}";
            $suffix++;
        }

        return $candidate;
    }

    private function slugExists(string $slug, ?int $ignoreGameId): bool
    {
        return Game::withTrashed()
            ->where('slug', $slug)
            ->when($ignoreGameId !== null, fn ($q) => $q->whereKeyNot($ignoreGameId))
            ->exists();
    }

    private function assertDraftUploadQuotaAvailable(int $submissionId, AssetType $assetType): void
    {
        $submission = Submission::query()->findOrFail($submissionId);

        if ($submission->status !== SubmissionStatus::Draft) {
            $this->abortJson(
                status: Response::HTTP_CONFLICT,
                message: 'Assets can only be uploaded while the submission is a draft.',
                code: 'SUBMISSION_LOCKED',
            );
        }

        $quotaLimit = self::ASSET_QUOTAS[$assetType->value] ?? 1;
        $existingCount = GameAsset::query()
            ->where('submission_id', $submissionId)
            ->where('asset_type', $assetType)
            ->count();

        if ($existingCount >= $quotaLimit) {
            $this->abortJson(
                status: Response::HTTP_CONFLICT,
                message: sprintf('Maximum asset quota (%d) reached for type [%s].', $quotaLimit, $assetType->value),
                code: 'ASSET_LIMIT_REACHED',
            );
        }
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    private function createGameWithSlugRetry(int $developerProfileId, array $validated): Game
    {
        for ($attempt = 1; $attempt <= 2; $attempt++) {
            $game = new Game;
            $game->developer_profile_id = $developerProfileId;
            $game->title = $validated['title'];
            $game->slug = $this->generateUniqueSlug(
                $attempt === 1 ? $validated['title'] : $validated['title'].'-'.Str::lower(Str::random(4)),
            );
            $game->description = $validated['description'];
            $game->publisher_name = $validated['publisher_name'] ?? null;
            $game->game_mode = $validated['game_mode'];
            $game->primary_language = $validated['primary_language'];
            $game->release_status = GameReleaseStatus::Unreleased;

            try {
                $game->save();

                return $game;
            } catch (UniqueConstraintViolationException $exception) {
                if ($attempt === 2) {
                    throw $exception;
                }
            }
        }

        return $game;
    }

    private function safeDeleteFile(?string $disk, ?string $storageKey): void
    {
        try {
            $this->assetStorageService->delete($disk, $storageKey);
        } catch (Throwable $exception) {
            report($exception);
        }
    }

    private function abortJson(int $status, string $message, string $code): never
    {
        throw new HttpResponseException(response()->json([
            'message' => $message,
            'code' => $code,
        ], $status));
    }

    /**
     * @return array{game_id: int, version_id: int}
     */
    public function resolveSubmissionContextOrFail(Submission $submission): array
    {
        $submission->loadMissing('gameVersion.game');
        $version = $submission->gameVersion;
        $game = $version?->game;

        if (! $version instanceof GameVersion || ! $game instanceof Game) {
            $this->abortJson(
                status: Response::HTTP_NOT_FOUND,
                message: 'The parent game or version for this submission no longer exists.',
                code: 'SUBMISSION_PARENT_NOT_FOUND',
            );
        }

        return [
            'game_id' => (int) $game->id,
            'version_id' => (int) $version->id,
        ];
    }

    private function assertVerifiedDeveloperOwner(User $user, ?DeveloperProfile $profile, Game $game): void
    {
        if (
            ! $profile instanceof DeveloperProfile
            || $profile->trashed()
            || (int) $game->developer_profile_id !== (int) $profile->id
        ) {
            $this->abortJson(
                status: Response::HTTP_FORBIDDEN,
                message: 'You do not have permission to modify this game.',
                code: 'SUBMISSION_ACCESS_FORBIDDEN',
            );
        }

        if (
            $user->account_status !== AccountStatus::Active
            || ! $user->hasVerifiedEmail()
            || $profile->verification_status !== DeveloperVerificationStatus::Verified
            || ! $user->hasRole('developer')
        ) {
            $this->abortJson(
                status: Response::HTTP_FORBIDDEN,
                message: 'Only verified developer studios may perform this action.',
                code: 'DEVELOPER_NOT_VERIFIED',
            );
        }
    }

    /**
     * @return list<array{disk: string, key: string}>
     */
    private function cloneSubmissionAssets(Submission $source, Submission $target, User $actor): array
    {
        $assets = GameAsset::query()
            ->where('submission_id', $source->id)
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        /** @var list<array{disk: string, key: string}> $copiedFiles */
        $copiedFiles = [];

        try {
            foreach ($assets as $asset) {
                $copied = $this->assetStorageService->copyToSubmission($asset, $target);
                $copiedFiles[] = [
                    'disk' => $copied['storage_disk'],
                    'key' => $copied['storage_key'],
                ];

                $clone = new GameAsset;
                $clone->submission_id = $target->id;
                $clone->uploaded_by = $actor->id;
                $clone->asset_type = $asset->asset_type;
                $clone->visibility = AssetVisibility::Private;
                $clone->storage_disk = $copied['storage_disk'];
                $clone->storage_key = $copied['storage_key'];
                $clone->original_filename = $asset->original_filename;
                $clone->mime_type = $asset->mime_type;
                $clone->file_size_bytes = $asset->file_size_bytes;
                $clone->sort_order = $asset->sort_order;
                $clone->save();
            }

            return $copiedFiles;
        } catch (Throwable $exception) {
            foreach ($copiedFiles as $file) {
                $this->safeDeleteFile($file['disk'], $file['key']);
            }

            throw $exception;
        }
    }

    private function cloneSubmissionDeclaration(Submission $source, Submission $target, User $actor): void
    {
        $sourceDeclaration = ContentDeclaration::query()
            ->where('submission_id', $source->id)
            ->with('details')
            ->first();

        if (! $sourceDeclaration instanceof ContentDeclaration) {
            return;
        }

        $declaration = new ContentDeclaration;
        $declaration->submission_id = $target->id;
        $declaration->declared_by = $actor->id;
        $declaration->additional_notes = $sourceDeclaration->additional_notes;
        $declaration->confirmed_accurate = false;
        $declaration->declared_at = null;
        $declaration->save();

        foreach ($sourceDeclaration->details as $detail) {
            $clonedDetail = new DeclarationDetail;
            $clonedDetail->content_declaration_id = $declaration->id;
            $clonedDetail->indicator_id = $detail->indicator_id;
            $clonedDetail->is_present = $detail->is_present;
            $clonedDetail->severity = $detail->severity;
            $clonedDetail->developer_notes = $detail->developer_notes;
            $clonedDetail->save();
        }
    }
}
