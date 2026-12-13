<?php

namespace App\Services;

use App\Enums\AccountStatus;
use App\Models\Role;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

/**
 * Handles Admin user directory queries and concurrency-safe RBAC & account status mutations.
 */
class AdminUserRoleService
{
    public function __construct(
        private readonly AuditLogService $auditLogService,
    ) {}

    /**
     * @param  array<string, mixed>  $filters
     */
    public function listUsers(array $filters = []): LengthAwarePaginator
    {
        $perPage = min(max((int) ($filters['per_page'] ?? 15), 1), 100);

        return User::query()
            ->with(['roles:id,slug,name', 'developerProfile'])
            ->when(
                is_string($filters['search'] ?? null) && trim((string) $filters['search']) !== '',
                function ($query) use ($filters): void {
                    $escaped = str_replace(
                        ['\\', '%', '_'],
                        ['\\\\', '\\%', '\\_'],
                        trim((string) $filters['search']),
                    );
                    $term = '%'.$escaped.'%';

                    $query->where(function ($subQuery) use ($term): void {
                        $subQuery->where('full_name', 'like', $term)
                            ->orWhere('username', 'like', $term)
                            ->orWhere('email', 'like', $term);
                    });
                },
            )
            ->when(
                is_string($filters['role'] ?? null) && trim((string) $filters['role']) !== '',
                function ($query) use ($filters): void {
                    $roleSlug = strtolower(trim((string) $filters['role']));
                    $query->whereHas('roles', fn ($roleQuery) => $roleQuery->where('slug', $roleSlug));
                },
            )
            ->when(
                is_string($filters['account_status'] ?? null) && trim((string) $filters['account_status']) !== '',
                function ($query) use ($filters): void {
                    $query->where('account_status', strtolower(trim((string) $filters['account_status'])));
                },
            )
            ->orderByDesc('id')
            ->paginate($perPage);
    }

    /**
     * @param  list<string>  $roleSlugs
     */
    public function updateRoles(User $actor, User $target, array $roleSlugs): User
    {
        $normalizedSlugs = array_values(array_unique(array_filter(
            array_map(
                static fn (string $slug): string => strtolower(trim($slug)),
                $roleSlugs,
            ),
            static fn (string $slug): bool => $slug !== '',
        )));

        if ($normalizedSlugs === []) {
            throw ValidationException::withMessages([
                'role_slugs' => ['At least one valid role slug is required.'],
            ]);
        }

        return DB::transaction(function () use ($actor, $target, $normalizedSlugs): User {
            $lockedUsers = $this->lockUsersForAdminMutation($actor, $target);
            $lockedActor = $this->assertAuthorizedLockedActor($lockedUsers, $actor);

            /** @var User $lockedTarget */
            $lockedTarget = $lockedUsers->firstWhere('id', $target->id)
                ?? User::query()->with('roles:id,slug,name')->whereKey($target->id)->lockForUpdate()->firstOrFail();

            $willKeepAdmin = in_array('admin', $normalizedSlugs, true);

            if ($lockedActor->is($lockedTarget) && ! $willKeepAdmin) {
                throw ValidationException::withMessages([
                    'role_slugs' => ['Administrators cannot remove their own admin role.'],
                ]);
            }

            if (! $willKeepAdmin && $lockedTarget->hasRole('admin') && $this->countRemainingActiveVerifiedAdmins($lockedUsers, $lockedTarget) < 1) {
                throw ValidationException::withMessages([
                    'role_slugs' => ['Cannot remove the admin role from the last active verified administrator.'],
                ]);
            }

            $roleIds = Role::query()->whereIn('slug', $normalizedSlugs)->pluck('id')->all();

            if (count($roleIds) !== count($normalizedSlugs)) {
                throw ValidationException::withMessages([
                    'role_slugs' => ['One or more specified role slugs are invalid.'],
                ]);
            }

            $oldSlugs = $lockedTarget->roles->pluck('slug')->sort()->values()->all();

            $lockedTarget->roles()->sync($roleIds);
            $lockedTarget->load(['roles:id,slug,name', 'developerProfile']);

            $newSlugs = $lockedTarget->roles->pluck('slug')->sort()->values()->all();

            $this->auditLogService->record(
                action: 'admin.user_roles_updated',
                auditable: $lockedTarget,
                actor: $lockedActor,
                oldValues: ['roles' => $oldSlugs],
                newValues: ['roles' => $newSlugs],
            );

            return $lockedTarget;
        });
    }

    public function updateStatus(User $actor, User $target, AccountStatus $status, ?string $reason = null): User
    {
        return DB::transaction(function () use ($actor, $target, $status, $reason): User {
            $lockedUsers = $this->lockUsersForAdminMutation($actor, $target);
            $lockedActor = $this->assertAuthorizedLockedActor($lockedUsers, $actor);

            /** @var User $lockedTarget */
            $lockedTarget = $lockedUsers->firstWhere('id', $target->id)
                ?? User::query()->with('roles:id,slug,name')->whereKey($target->id)->lockForUpdate()->firstOrFail();

            if ($status === AccountStatus::Suspended) {
                if ($lockedActor->is($lockedTarget)) {
                    throw ValidationException::withMessages([
                        'account_status' => ['Administrators cannot suspend their own account.'],
                    ]);
                }

                if ($lockedTarget->hasRole('admin') && $this->countRemainingActiveVerifiedAdmins($lockedUsers, $lockedTarget) < 1) {
                    throw ValidationException::withMessages([
                        'account_status' => ['Cannot suspend the last active verified administrator.'],
                    ]);
                }
            }

            $oldStatus = $lockedTarget->account_status->value;

            $lockedTarget->account_status = $status;
            $lockedTarget->save();

            if ($status === AccountStatus::Suspended) {
                $lockedTarget->tokens()->delete();
            }

            $lockedTarget->load(['roles:id,slug,name', 'developerProfile']);

            $this->auditLogService->record(
                action: 'admin.user_status_updated',
                auditable: $lockedTarget,
                actor: $lockedActor,
                oldValues: ['account_status' => $oldStatus],
                newValues: [
                    'account_status' => $status->value,
                    'reason' => $reason,
                ],
            );

            return $lockedTarget;
        });
    }

    /**
     * Lock the actor, target user, and all active verified admin rows in ascending primary-key order
     * inside the transaction to avoid deadlocks, stale-actor TOCTOU, and concurrent last-admin removals.
     *
     * @return Collection<int, User>
     */
    private function lockUsersForAdminMutation(User $actor, User $target): Collection
    {
        $lockedUsers = User::query()
            ->where(function ($query) use ($actor, $target): void {
                $query->whereKey($actor->id)
                    ->orWhereKey($target->id)
                    ->orWhere(function ($adminQuery): void {
                        $adminQuery->where('account_status', AccountStatus::Active)
                            ->whereNotNull('email_verified_at')
                            ->whereHas('roles', fn ($roleQuery) => $roleQuery->where('slug', 'admin'));
                    });
            })
            ->orderBy('id')
            ->lockForUpdate()
            ->get();

        $lockedUsers->load('roles:id,slug,name');

        return $lockedUsers;
    }

    /**
     * Re-verify inside the transaction lock that the acting administrator was not concurrently demoted or suspended.
     *
     * @param  Collection<int, User>  $lockedUsers
     */
    private function assertAuthorizedLockedActor(Collection $lockedUsers, User $actor): User
    {
        $lockedActor = $lockedUsers->firstWhere('id', $actor->id);

        if (! $lockedActor instanceof User
            || $lockedActor->account_status !== AccountStatus::Active
            || ! $lockedActor->hasVerifiedEmail()
            || ! $lockedActor->hasRole('admin')) {
            throw new HttpResponseException(response()->json([
                'message' => 'Actor is no longer authorized to perform this action.',
                'code' => 'FORBIDDEN_ROLE',
            ], Response::HTTP_FORBIDDEN));
        }

        return $lockedActor;
    }

    /**
     * @param  Collection<int, User>  $lockedUsers
     */
    private function countRemainingActiveVerifiedAdmins(Collection $lockedUsers, User $excludedUser): int
    {
        return $lockedUsers
            ->filter(fn (User $candidate): bool => $candidate->id !== $excludedUser->id
                && $candidate->account_status === AccountStatus::Active
                && $candidate->email_verified_at !== null
                && $candidate->hasRole('admin'))
            ->count();
    }
}
