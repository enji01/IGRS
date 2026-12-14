<?php

namespace App\Services;

use App\Enums\AccountStatus;
use App\Enums\DeveloperVerificationStatus;
use App\Enums\GameReleaseStatus;
use App\Enums\SubmissionStatus;
use App\Models\AuditLog;
use App\Models\ClassificationCategory;
use App\Models\ClassificationIndicator;
use App\Models\DeveloperProfile;
use App\Models\Game;
use App\Models\Submission;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

/**
 * Handles Admin Governance dashboard KPIs, IGRS system settings mutations, and immutable audit log explorer queries.
 */
class AdminGovernanceService
{
    public function __construct(
        private readonly AuditLogService $auditLogService,
        private readonly InAppNotificationService $inAppNotificationService,
    ) {}

    /**
     * @return array{
     *     user_counts: array{total: int, active: int, suspended: int, archived: int},
     *     developer_counts: array{pending: int, verified: int, rejected: int},
     *     submission_counts: array{total_games: int, released_games: int, in_review: int, revision_required: int, approved: int, rejected: int},
     *     settings_counts: array{categories_count: int, active_indicators_count: int, total_indicators_count: int},
     *     recent_audit_logs: Collection<int, AuditLog>,
     *     unread_notifications_count: int
     * }
     */
    public function getDashboardSummary(User $user): array
    {
        $activeUsers = User::query()->where('account_status', AccountStatus::Active)->count();
        $suspendedUsers = User::query()->where('account_status', AccountStatus::Suspended)->count();
        $archivedUsers = User::onlyTrashed()->count();

        $pendingDevs = DeveloperProfile::query()
            ->where('verification_status', DeveloperVerificationStatus::Pending)
            ->count();
        $verifiedDevs = DeveloperProfile::query()
            ->where('verification_status', DeveloperVerificationStatus::Verified)
            ->count();
        $rejectedDevs = DeveloperProfile::query()
            ->where('verification_status', DeveloperVerificationStatus::Rejected)
            ->count();

        $totalGames = Game::query()->count();
        $releasedGames = Game::query()
            ->where('release_status', GameReleaseStatus::Released)
            ->count();

        $inReviewStatuses = [
            SubmissionStatus::Submitted->value,
            SubmissionStatus::Validation->value,
            SubmissionStatus::AiAnalysis->value,
            SubmissionStatus::WaitingForReview->value,
            SubmissionStatus::AiUnavailable->value,
            SubmissionStatus::UnderEvaluation->value,
        ];

        $inReviewSubs = Submission::query()
            ->whereIn('status', $inReviewStatuses)
            ->count();
        $revisionSubs = Submission::query()
            ->where('status', SubmissionStatus::RevisionRequired)
            ->count();
        $approvedSubs = Submission::query()
            ->where('status', SubmissionStatus::Approved)
            ->count();
        $rejectedSubs = Submission::query()
            ->where('status', SubmissionStatus::Rejected)
            ->count();

        $categoriesCount = ClassificationCategory::query()->count();
        $totalIndicatorsCount = ClassificationIndicator::query()->count();
        $activeIndicatorsCount = ClassificationIndicator::query()->where('is_active', true)->count();

        $recentAuditLogs = AuditLog::query()
            ->with(['actor' => fn ($query) => $query->withTrashed()->select(['id', 'full_name', 'username'])])
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(5)
            ->get();

        return [
            'user_counts' => [
                'total' => $activeUsers + $suspendedUsers,
                'active' => $activeUsers,
                'suspended' => $suspendedUsers,
                'archived' => $archivedUsers,
            ],
            'developer_counts' => [
                'pending' => $pendingDevs,
                'verified' => $verifiedDevs,
                'rejected' => $rejectedDevs,
            ],
            'submission_counts' => [
                'total_games' => $totalGames,
                'released_games' => $releasedGames,
                'in_review' => $inReviewSubs,
                'revision_required' => $revisionSubs,
                'approved' => $approvedSubs,
                'rejected' => $rejectedSubs,
            ],
            'settings_counts' => [
                'categories_count' => $categoriesCount,
                'active_indicators_count' => $activeIndicatorsCount,
                'total_indicators_count' => $totalIndicatorsCount,
            ],
            'recent_audit_logs' => $recentAuditLogs,
            'unread_notifications_count' => $this->inAppNotificationService->unreadCountForUser($user),
        ];
    }

    /**
     * @param  array<string, mixed>  $filters
     */
    public function listAuditLogs(array $filters = []): LengthAwarePaginator
    {
        $perPage = min(max((int) ($filters['per_page'] ?? 20), 1), 100);

        return AuditLog::query()
            ->with(['actor' => fn ($query) => $query->withTrashed()->select(['id', 'full_name', 'username'])])
            ->when(
                is_string($filters['search'] ?? null) && trim((string) $filters['search']) !== '',
                function ($query) use ($filters): void {
                    $term = '%'.$this->escapeLikeWildcards(trim((string) $filters['search'])).'%';

                    $query->where(function ($subQuery) use ($term): void {
                        $subQuery->where('action', 'like', $term)
                            ->orWhere('actor_email', 'like', $term)
                            ->orWhere('auditable_type', 'like', $term);
                    });
                },
            )
            ->when(
                is_string($filters['actor_type'] ?? null) && trim((string) $filters['actor_type']) !== '',
                fn ($query) => $query->where('actor_type', strtolower(trim((string) $filters['actor_type']))),
            )
            ->when(
                is_string($filters['action'] ?? null) && trim((string) $filters['action']) !== '',
                function ($query) use ($filters): void {
                    $escaped = $this->escapeLikeWildcards(trim((string) $filters['action']));
                    $query->where('action', 'like', $escaped.'%');
                },
            )
            ->when(
                is_string($filters['date_from'] ?? null) && trim((string) $filters['date_from']) !== '',
                fn ($query) => $query->where(
                    'created_at',
                    '>=',
                    CarbonImmutable::parse(trim((string) $filters['date_from']))->startOfDay(),
                ),
            )
            ->when(
                is_string($filters['date_to'] ?? null) && trim((string) $filters['date_to']) !== '',
                fn ($query) => $query->where(
                    'created_at',
                    '<=',
                    CarbonImmutable::parse(trim((string) $filters['date_to']))->endOfDay(),
                ),
            )
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($perPage);
    }

    /**
     * @return array{
     *     categories: Collection<int, ClassificationCategory>,
     *     indicators: Collection<int, ClassificationIndicator>
     * }
     */
    public function getSettings(): array
    {
        return [
            'categories' => ClassificationCategory::query()
                ->orderBy('sort_order')
                ->orderBy('id')
                ->get(),
            'indicators' => ClassificationIndicator::query()
                ->with('defaultMinAgeCategory')
                ->orderBy('sort_order')
                ->orderBy('id')
                ->get(),
        ];
    }

    /**
     * Update descriptive metadata of a locked IGRS category (RULE-02 forbids mutating code, min_age, sort_order, or active state).
     *
     * @param  array<string, mixed>  $validated
     */
    public function updateCategorySetting(
        User $actor,
        ClassificationCategory $category,
        array $validated,
    ): ClassificationCategory {
        return DB::transaction(function () use ($actor, $category, $validated): ClassificationCategory {
            $locked = ClassificationCategory::query()
                ->whereKey($category->id)
                ->lockForUpdate()
                ->firstOrFail();

            $oldValues = [];
            $newValues = [];

            if (array_key_exists('name', $validated) && $validated['name'] !== $locked->name) {
                $oldValues['name'] = $locked->name;
                $newValues['name'] = $validated['name'];
                $locked->name = (string) $validated['name'];
            }

            if (array_key_exists('description', $validated) && $validated['description'] !== $locked->description) {
                $oldValues['description'] = $locked->description;
                $newValues['description'] = $validated['description'];
                $locked->description = (string) $validated['description'];
            }

            if ($locked->isDirty()) {
                $locked->save();

                $this->auditLogService->record(
                    action: 'admin.category_updated',
                    auditable: $locked,
                    actor: $actor,
                    oldValues: $oldValues,
                    newValues: $newValues,
                );
            }

            return $locked;
        });
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    public function storeIndicator(User $actor, array $validated): ClassificationIndicator
    {
        try {
            return DB::transaction(function () use ($actor, $validated): ClassificationIndicator {
                // Lock entire small master indicator table to compute deterministic sort order
                $existing = ClassificationIndicator::query()
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get();

                $maxSortOrder = (int) ($existing->max('sort_order') ?? 0);

                $indicator = new ClassificationIndicator;
                $indicator->code = (string) $validated['code'];
                $indicator->name = (string) $validated['name'];
                $indicator->description = (string) $validated['description'];
                $indicator->default_min_age_category_id = $validated['default_min_age_category_id'] ?? null;
                $indicator->sort_order = (int) ($validated['sort_order'] ?? min($maxSortOrder + 1, 65535));
                $indicator->is_active = (bool) ($validated['is_active'] ?? true);
                $indicator->save();

                $indicator->load('defaultMinAgeCategory');

                $this->auditLogService->record(
                    action: 'admin.indicator_created',
                    auditable: $indicator,
                    actor: $actor,
                    newValues: [
                        'code' => $indicator->code,
                        'name' => $indicator->name,
                        'default_min_age_category_id' => $indicator->default_min_age_category_id,
                        'sort_order' => $indicator->sort_order,
                        'is_active' => $indicator->is_active,
                    ],
                );

                return $indicator;
            });
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages([
                'code' => ['The code has already been taken.'],
            ]);
        }
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    public function updateIndicator(
        User $actor,
        ClassificationIndicator $indicator,
        array $validated,
    ): ClassificationIndicator {
        return DB::transaction(function () use ($actor, $indicator, $validated): ClassificationIndicator {
            // Lock all rows to eliminate write-skew when deactivating indicators simultaneously
            $allIndicators = ClassificationIndicator::query()
                ->orderBy('id')
                ->lockForUpdate()
                ->get();

            $locked = $allIndicators->firstWhere('id', $indicator->id);
            if (! $locked instanceof ClassificationIndicator) {
                throw new HttpResponseException(response()->json([
                    'message' => 'Classification indicator not found.',
                    'code' => 'INDICATOR_NOT_FOUND',
                ], Response::HTTP_NOT_FOUND));
            }

            if (array_key_exists('is_active', $validated) && ! (bool) $validated['is_active'] && $locked->is_active) {
                $otherActiveCount = $allIndicators
                    ->filter(fn (ClassificationIndicator $item): bool => $item->id !== $locked->id && (bool) $item->is_active)
                    ->count();

                if ($otherActiveCount < 1) {
                    throw new HttpResponseException(response()->json([
                        'message' => 'At least one classification indicator must remain active.',
                        'code' => 'CANNOT_DEACTIVATE_LAST_INDICATOR',
                    ], Response::HTTP_CONFLICT));
                }
            }

            $oldValues = [];
            $newValues = [];

            foreach (['name', 'description', 'default_min_age_category_id', 'sort_order', 'is_active'] as $field) {
                if (! array_key_exists($field, $validated)) {
                    continue;
                }

                $incoming = match ($field) {
                    'is_active' => (bool) $validated[$field],
                    'sort_order' => (int) $validated[$field],
                    'default_min_age_category_id' => $validated[$field] !== null ? (int) $validated[$field] : null,
                    default => (string) $validated[$field],
                };

                if ($locked->{$field} !== $incoming) {
                    $oldValues[$field] = $locked->{$field};
                    $newValues[$field] = $incoming;
                    $locked->{$field} = $incoming;
                }
            }

            if ($locked->isDirty()) {
                $locked->save();

                $this->auditLogService->record(
                    action: 'admin.indicator_updated',
                    auditable: $locked,
                    actor: $actor,
                    oldValues: $oldValues,
                    newValues: $newValues,
                );
            }

            return $locked->load('defaultMinAgeCategory');
        });
    }

    private function escapeLikeWildcards(string $value): string
    {
        return str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $value);
    }
}
