<?php

namespace App\Services;

use App\Enums\AccountStatus;
use App\Models\DeveloperProfile;
use App\Models\Game;
use App\Models\GameVersion;
use App\Models\InAppNotification;
use App\Models\Submission;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Str;

/**
 * Manages persisted in-app notifications, COI-aware role fan-out, and strict action URL sanitization.
 */
class InAppNotificationService
{
    public function sanitizeActionUrl(?string $url): ?string
    {
        if (! is_string($url)) {
            return null;
        }

        $trimmed = trim($url);
        if ($trimmed === '' || preg_match('/[\x00-\x1F\x7F]/', $trimmed) === 1 || mb_strlen($trimmed) > 255) {
            return null;
        }

        if (! str_starts_with($trimmed, '/') || str_starts_with($trimmed, '//') || str_starts_with($trimmed, '/\\')) {
            return null;
        }

        return $trimmed;
    }

    /**
     * @param  array<string, mixed>  $metadata
     */
    public function notifyUser(
        User|int $user,
        string $eventType,
        string $title,
        string $body,
        ?string $actionUrl = null,
        array $metadata = [],
    ): InAppNotification {
        $userId = $user instanceof User ? (int) $user->id : (int) $user;

        $notification = new InAppNotification;
        $notification->forceFill([
            'user_id' => $userId,
            'event_type' => Str::limit(trim($eventType), 80, ''),
            'title' => Str::limit(trim($title), 200, ''),
            'body' => trim($body),
            'action_url' => $this->sanitizeActionUrl($actionUrl),
            'metadata' => $metadata !== [] ? $metadata : null,
            'read_at' => null,
        ])->save();

        return $notification;
    }

    /**
     * Dispatch an in-app notification to all active verified users holding any of the given role slugs.
     *
     * @param  list<string>  $roleSlugs
     * @param  array<string, mixed>  $metadata
     * @param  list<int>  $excludeUserIds
     */
    public function notifyRoles(
        array $roleSlugs,
        string $eventType,
        string $title,
        string $body,
        ?string $actionUrl = null,
        array $metadata = [],
        array $excludeUserIds = [],
    ): int {
        $normalizedSlugs = array_values(array_unique(array_map(
            fn (string $slug): string => strtolower(trim($slug)),
            $roleSlugs,
        )));

        if ($normalizedSlugs === []) {
            return 0;
        }

        $recipientIds = User::query()
            ->where('account_status', AccountStatus::Active)
            ->whereNotNull('email_verified_at')
            ->whereNull('deleted_at')
            ->when(
                $excludeUserIds !== [],
                fn ($query) => $query->whereNotIn('id', array_values(array_unique(array_map('intval', $excludeUserIds)))),
            )
            ->whereHas('roles', function ($roleQuery) use ($normalizedSlugs): void {
                $roleQuery->whereIn('slug', $normalizedSlugs);
            })
            ->distinct()
            ->pluck('id')
            ->map(fn ($id): int => (int) $id)
            ->all();

        $count = 0;
        foreach ($recipientIds as $recipientId) {
            $this->notifyUser($recipientId, $eventType, $title, $body, $actionUrl, $metadata);
            $count++;
        }

        return $count;
    }

    /**
     * @param  array<string, mixed>  $metadata
     */
    public function notifySubmissionDeveloperOwner(
        int $submissionId,
        string $eventType,
        string $title,
        string $body,
        ?string $actionUrl = null,
        array $metadata = [],
    ): int {
        $submission = Submission::query()->find($submissionId);
        if (! $submission instanceof Submission) {
            return 0;
        }

        $version = GameVersion::withTrashed()->find($submission->game_version_id);
        $game = $version instanceof GameVersion ? Game::withTrashed()->find($version->game_id) : null;
        $profile = $game instanceof Game ? DeveloperProfile::withTrashed()->find($game->developer_profile_id) : null;

        if (
            ! $version instanceof GameVersion
            || $version->trashed()
            || ! $game instanceof Game
            || $game->trashed()
            || ! $profile instanceof DeveloperProfile
            || $profile->trashed()
        ) {
            return 0;
        }

        $candidateIds = array_values(array_unique(array_filter([
            (int) $submission->submitted_by,
            (int) $profile->user_id,
        ], fn (int $id): bool => $id > 0)));

        $activeUserIds = User::query()
            ->whereIn('id', $candidateIds)
            ->where('account_status', AccountStatus::Active)
            ->whereNotNull('email_verified_at')
            ->whereNull('deleted_at')
            ->pluck('id')
            ->map(fn ($id): int => (int) $id)
            ->all();

        $count = 0;
        foreach ($activeUserIds as $userId) {
            $this->notifyUser($userId, $eventType, $title, $body, $actionUrl, $metadata);
            $count++;
        }

        return $count;
    }

    /**
     * @param  array<string, mixed>  $metadata
     */
    public function notifyEligibleEvaluatorsForSubmission(
        int $submissionId,
        string $eventType,
        string $title,
        string $body,
        ?string $actionUrl = null,
        array $metadata = [],
    ): int {
        $submission = Submission::query()->find($submissionId);
        if (! $submission instanceof Submission) {
            return 0;
        }

        $version = GameVersion::withTrashed()->find($submission->game_version_id);
        $game = $version instanceof GameVersion ? Game::withTrashed()->find($version->game_id) : null;
        if (
            ! $version instanceof GameVersion
            || $version->trashed()
            || ! $game instanceof Game
            || $game->trashed()
        ) {
            return 0;
        }

        $studioOwnerUserId = DeveloperProfile::withTrashed()
            ->whereKey($game->developer_profile_id)
            ->value('user_id');

        $excluded = array_values(array_unique(array_filter([
            (int) $submission->submitted_by,
            $studioOwnerUserId !== null ? (int) $studioOwnerUserId : 0,
        ], fn (int $id): bool => $id > 0)));

        return $this->notifyRoles(
            roleSlugs: ['evaluator'],
            eventType: $eventType,
            title: $title,
            body: $body,
            actionUrl: $actionUrl,
            metadata: $metadata,
            excludeUserIds: $excluded,
        );
    }

    public function notifyAccountIfEligible(
        int $userId,
        string $eventType,
        string $title,
        string $body,
        ?string $actionUrl = null,
        array $metadata = [],
    ): ?InAppNotification {
        $eligible = User::query()
            ->whereKey($userId)
            ->where('account_status', AccountStatus::Active)
            ->whereNotNull('email_verified_at')
            ->whereNull('deleted_at')
            ->exists();

        if (! $eligible) {
            return null;
        }

        return $this->notifyUser($userId, $eventType, $title, $body, $actionUrl, $metadata);
    }

    /**
     * @return array{paginator: LengthAwarePaginator, unread_count: int}
     */
    public function listForUser(User $user, bool $unreadOnly = false, int $perPage = 15): array
    {
        $boundedPerPage = min(max($perPage, 1), 50);

        $query = InAppNotification::query()
            ->where('user_id', $user->id)
            ->when($unreadOnly, fn ($q) => $q->whereNull('read_at'))
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        return [
            'paginator' => $query->paginate($boundedPerPage),
            'unread_count' => $this->unreadCountForUser($user),
        ];
    }

    public function unreadCountForUser(User $user): int
    {
        return InAppNotification::query()
            ->where('user_id', $user->id)
            ->whereNull('read_at')
            ->count();
    }

    public function markRead(InAppNotification $notification): InAppNotification
    {
        if ($notification->read_at === null) {
            $notification->forceFill(['read_at' => now()])->save();
        }

        return $notification->fresh();
    }

    public function markAllRead(User $user): int
    {
        return InAppNotification::query()
            ->where('user_id', $user->id)
            ->whereNull('read_at')
            ->update([
                'read_at' => now(),
                'updated_at' => now(),
            ]);
    }
}
