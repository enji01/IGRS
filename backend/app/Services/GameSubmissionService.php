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
        return DB::transaction(function () use ($user, $submission, $validated): Submission {
            $lockedSubmission = Submission::query()->whereKey($submission->id)->lockForUpdate()->firstOrFail();

            if ($lockedSubmission->status !== SubmissionStatus::Draft) {
                $this->abortJson(
                    status: Response::HTTP_CONFLICT,
                    message: 'Only draft submissions may be modified.',
                    code: 'SUBMISSION_LOCKED',
                );
            }

            $lockedVersion = GameVersion::query()->whereKey($lockedSubmission->game_version_id)->lockForUpdate()->firstOrFail();
            $lockedGame = Game::query()->whereKey($lockedVersion->game_id)->lockForUpdate()->firstOrFail();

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
        $this->assertDraftUploadQuotaAvailable($submission->id, $assetType);

        $stored = $this->assetStorageService->store($submission, $file);

        try {
            return DB::transaction(function () use ($user, $submission, $assetType, $sortOrder, $stored): GameAsset {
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

        DB::transaction(function () use ($user, $submission, $gameAsset): void {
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
        return DB::transaction(function () use ($user, $submission, $validated): ContentDeclaration {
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
        $submitted = DB::transaction(function () use ($user, $submission): Submission {
            $lockedSubmission = Submission::query()->whereKey($submission->id)->lockForUpdate()->firstOrFail();
            $lockedVersion = GameVersion::query()->whereKey($lockedSubmission->game_version_id)->lockForUpdate()->firstOrFail();
            $lockedGame = Game::query()->whereKey($lockedVersion->game_id)->lockForUpdate()->firstOrFail();
            $lockedUser = User::query()->whereKey($user->id)->with('roles')->lockForUpdate()->firstOrFail();
            $lockedProfile = DeveloperProfile::withTrashed()
                ->where('user_id', $lockedUser->id)
                ->lockForUpdate()
                ->first();

            if (
                ! $lockedProfile instanceof DeveloperProfile
                || $lockedProfile->trashed()
                || (int) $lockedGame->developer_profile_id !== (int) $lockedProfile->id
            ) {
                $this->abortJson(
                    status: Response::HTTP_FORBIDDEN,
                    message: 'You do not have permission to submit this game.',
                    code: 'SUBMISSION_ACCESS_FORBIDDEN',
                );
            }

            if (
                $lockedUser->account_status !== AccountStatus::Active
                || ! $lockedUser->hasVerifiedEmail()
                || $lockedProfile->verification_status !== DeveloperVerificationStatus::Verified
                || ! $lockedUser->hasRole('developer')
            ) {
                $this->abortJson(
                    status: Response::HTTP_FORBIDDEN,
                    message: 'Only verified developer studios may submit a game for IGRS rating.',
                    code: 'DEVELOPER_NOT_VERIFIED',
                );
            }

            $previousStatus = $lockedSubmission->status;
            $this->stateMachine->assertTransition($previousStatus, SubmissionStatus::Submitted);

            $this->assertMinimumSubmissionCompleteness($lockedGame, $lockedSubmission);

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
                ],
            );

            return $this->loadFullSubmission($lockedSubmission);
        });

        AnalyzeSubmissionJob::dispatch($submitted->id)->afterCommit();

        return $submitted;
    }

    public function deleteDraft(User $user, Submission $submission): void
    {
        DB::transaction(function () use ($user, $submission): void {
            $lockedSubmission = Submission::query()->whereKey($submission->id)->lockForUpdate()->firstOrFail();

            if (
                $lockedSubmission->status !== SubmissionStatus::Draft
                || Evaluation::query()->where('submission_id', $lockedSubmission->id)->exists()
                || RatingDecision::query()->where('submission_id', $lockedSubmission->id)->exists()
            ) {
                $this->abortJson(
                    status: Response::HTTP_CONFLICT,
                    message: 'Only draft submissions without evaluation records may be permanently deleted.',
                    code: 'DRAFT_DELETE_FORBIDDEN',
                );
            }

            $lockedVersion = GameVersion::withTrashed()
                ->whereKey($lockedSubmission->game_version_id)
                ->lockForUpdate()
                ->first();

            $lockedGame = $lockedVersion instanceof GameVersion
                ? Game::withTrashed()->whereKey($lockedVersion->game_id)->lockForUpdate()->first()
                : null;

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
}
