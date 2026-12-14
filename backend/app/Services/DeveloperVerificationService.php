<?php

namespace App\Services;

use App\Enums\AccountStatus;
use App\Enums\DeveloperVerificationStatus;
use App\Models\DeveloperProfile;
use App\Models\Role;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Symfony\Component\HttpFoundation\Response;

/**
 * Handles developer studio registration, status-aware self updates, and concurrency-safe Admin verification.
 */
class DeveloperVerificationService
{
    private const MUTABLE_SUBMISSION_FIELDS = [
        'studio_name',
        'country',
        'website_url',
        'contact_email',
        'contact_phone',
        'supporting_document_note',
    ];

    private const OPERATIONAL_CONTACT_FIELDS = [
        'website_url',
        'contact_email',
        'contact_phone',
        'supporting_document_note',
    ];

    public function __construct(
        private readonly AuditLogService $auditLogService,
        private readonly InAppNotificationService $inAppNotificationService,
    ) {}

    public function getOwnProfile(User $user): DeveloperProfile
    {
        $profile = DeveloperProfile::withTrashed()
            ->where('user_id', $user->id)
            ->first();

        if (! $profile instanceof DeveloperProfile) {
            $this->abortJson(
                status: Response::HTTP_NOT_FOUND,
                message: 'Developer profile has not been registered yet.',
                code: 'DEVELOPER_PROFILE_NOT_FOUND',
            );
        }

        if ($profile->trashed()) {
            $this->abortJson(
                status: Response::HTTP_CONFLICT,
                message: 'This developer profile has been archived. Contact an administrator to restore it.',
                code: 'DEVELOPER_PROFILE_ARCHIVED',
            );
        }

        return $profile;
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    public function registerProfile(User $user, array $validated): DeveloperProfile
    {
        try {
            return DB::transaction(function () use ($user, $validated): DeveloperProfile {
                // Lock the existing user row first so concurrent requests from the same applicant serialize without InnoDB gap-lock deadlocks.
                $lockedUser = $this->lockAndAssertActiveVerifiedActor($user);

                $existing = DeveloperProfile::withTrashed()
                    ->where('user_id', $lockedUser->id)
                    ->lockForUpdate()
                    ->first();

                if ($existing instanceof DeveloperProfile) {
                    $this->abortJson(
                        status: Response::HTTP_CONFLICT,
                        message: 'A developer profile already exists for this account.',
                        code: 'DEVELOPER_PROFILE_ALREADY_EXISTS',
                    );
                }

                $profile = new DeveloperProfile;
                foreach (self::MUTABLE_SUBMISSION_FIELDS as $field) {
                    if (array_key_exists($field, $validated)) {
                        $profile->{$field} = $validated[$field];
                    }
                }

                $profile->user_id = $lockedUser->id;
                $profile->verification_status = DeveloperVerificationStatus::Pending;
                $profile->save();

                $this->auditLogService->record(
                    action: 'developer.profile_registered',
                    auditable: $profile,
                    actor: $lockedUser,
                    newValues: [
                        'studio_name' => $profile->studio_name,
                        'country' => $profile->country,
                        'website_url' => $profile->website_url,
                        'contact_email' => $profile->contact_email,
                        'contact_phone' => $profile->contact_phone,
                        'supporting_document_note' => $profile->supporting_document_note,
                        'verification_status' => DeveloperVerificationStatus::Pending->value,
                    ],
                );

                $studioName = (string) $profile->studio_name;
                $applicantUserId = (int) $lockedUser->id;
                DB::afterCommit(function () use ($studioName, $applicantUserId): void {
                    $this->inAppNotificationService->notifyRoles(
                        roleSlugs: ['admin'],
                        eventType: 'developer_profile_registered',
                        title: "Pengajuan Studio Developer Baru — {$studioName}",
                        body: 'Profil studio developer baru menunggu verifikasi Administrator.',
                        actionUrl: '/admin/developers',
                        metadata: ['studio_name' => $studioName],
                        excludeUserIds: [$applicantUserId],
                    );
                });

                return $profile;
            });
        } catch (UniqueConstraintViolationException) {
            $this->abortJson(
                status: Response::HTTP_CONFLICT,
                message: 'A developer profile already exists for this account.',
                code: 'DEVELOPER_PROFILE_ALREADY_EXISTS',
            );
        }
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    public function updateOwnProfile(User $user, array $validated): DeveloperProfile
    {
        return DB::transaction(function () use ($user, $validated): DeveloperProfile {
            $lockedProfile = DeveloperProfile::withTrashed()
                ->where('user_id', $user->id)
                ->lockForUpdate()
                ->first();

            if (! $lockedProfile instanceof DeveloperProfile) {
                $this->abortJson(
                    status: Response::HTTP_NOT_FOUND,
                    message: 'Developer profile has not been registered yet.',
                    code: 'DEVELOPER_PROFILE_NOT_FOUND',
                );
            }

            if ($lockedProfile->trashed()) {
                $this->abortJson(
                    status: Response::HTTP_CONFLICT,
                    message: 'This developer profile has been archived. Contact an administrator to restore it.',
                    code: 'DEVELOPER_PROFILE_ARCHIVED',
                );
            }

            $lockedUser = $this->lockAndAssertActiveVerifiedActor($user);

            if ($lockedProfile->verification_status === DeveloperVerificationStatus::Pending) {
                $this->abortJson(
                    status: Response::HTTP_CONFLICT,
                    message: 'Developer profile cannot be modified while verification is pending.',
                    code: 'DEVELOPER_PROFILE_LOCKED',
                );
            }

            if ($lockedProfile->verification_status === DeveloperVerificationStatus::Rejected) {
                return $this->resubmitRejectedProfile($lockedProfile, $lockedUser, $validated);
            }

            return $this->updateVerifiedContacts($lockedProfile, $lockedUser, $validated);
        });
    }

    /**
     * @param  array<string, mixed>  $filters
     */
    public function listDeveloperProfiles(array $filters = []): LengthAwarePaginator
    {
        $perPage = min(max((int) ($filters['per_page'] ?? 15), 1), 100);
        $rawStatus = strtolower(trim((string) ($filters['verification_status'] ?? '')));
        $effectiveStatus = $rawStatus !== '' ? $rawStatus : DeveloperVerificationStatus::Pending->value;

        return DeveloperProfile::query()
            ->with([
                'user:id,full_name,username,email,account_status',
                'verifier:id,full_name,username',
            ])
            ->when(
                $effectiveStatus !== 'all',
                fn ($query) => $query->where('verification_status', $effectiveStatus),
            )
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
                        $subQuery->where('studio_name', 'like', $term)
                            ->orWhere('contact_email', 'like', $term)
                            ->orWhereHas('user', function ($userQuery) use ($term): void {
                                $userQuery->where('full_name', 'like', $term)
                                    ->orWhere('username', 'like', $term)
                                    ->orWhere('email', 'like', $term);
                            });
                    });
                },
            )
            ->orderBy('created_at')
            ->orderBy('id')
            ->paginate($perPage);
    }

    public function verifyProfile(
        User $actor,
        DeveloperProfile $profile,
        DeveloperVerificationStatus $targetStatus,
        ?string $rejectionReason = null,
    ): DeveloperProfile {
        if (! in_array($targetStatus, [
            DeveloperVerificationStatus::Verified,
            DeveloperVerificationStatus::Rejected,
        ], true)) {
            throw ValidationException::withMessages([
                'verification_status' => ['Verification status must be either verified or rejected.'],
            ]);
        }

        $cleanReason = is_string($rejectionReason) ? trim($rejectionReason) : null;
        if ($targetStatus === DeveloperVerificationStatus::Rejected && (! is_string($cleanReason) || mb_strlen($cleanReason) < 10)) {
            throw ValidationException::withMessages([
                'rejection_reason' => ['Rejection reason must be at least 10 characters when rejecting a studio.'],
            ]);
        }

        return DB::transaction(function () use ($actor, $profile, $targetStatus, $cleanReason): DeveloperProfile {
            /** @var DeveloperProfile $lockedProfile */
            $lockedProfile = DeveloperProfile::query()
                ->whereKey($profile->id)
                ->lockForUpdate()
                ->firstOrFail();

            $lockedUsers = User::query()
                ->whereIn('id', array_values(array_unique([$actor->id, $lockedProfile->user_id])))
                ->orderBy('id')
                ->lockForUpdate()
                ->get();

            $lockedUsers->load('roles:id,slug');

            $lockedActor = $lockedUsers->firstWhere('id', $actor->id);
            if (! $lockedActor instanceof User
                || $lockedActor->account_status !== AccountStatus::Active
                || ! $lockedActor->hasVerifiedEmail()
                || ! $lockedActor->hasRole('admin')) {
                $this->abortJson(
                    status: Response::HTTP_FORBIDDEN,
                    message: 'Actor is no longer authorized to perform this action.',
                    code: 'FORBIDDEN_ROLE',
                );
            }

            $lockedTargetUser = $lockedUsers->firstWhere('id', $lockedProfile->user_id);
            if (! $lockedTargetUser instanceof User) {
                $this->abortJson(
                    status: Response::HTTP_CONFLICT,
                    message: 'Target developer account is unavailable or has been deleted.',
                    code: 'TARGET_USER_NOT_FOUND',
                );
            }

            if ($lockedActor->is($lockedTargetUser)) {
                $this->abortJson(
                    status: Response::HTTP_FORBIDDEN,
                    message: 'Administrators cannot verify or reject their own developer profile.',
                    code: 'SELF_VERIFICATION_FORBIDDEN',
                );
            }

            if ($lockedProfile->verification_status !== DeveloperVerificationStatus::Pending) {
                $this->abortJson(
                    status: Response::HTTP_CONFLICT,
                    message: 'Only pending developer profiles can be verified or rejected.',
                    code: 'INVALID_VERIFICATION_TRANSITION',
                );
            }

            if ($targetStatus === DeveloperVerificationStatus::Verified) {
                if ($lockedTargetUser->account_status === AccountStatus::Suspended) {
                    $this->abortJson(
                        status: Response::HTTP_CONFLICT,
                        message: 'Cannot approve a developer profile belonging to a suspended account.',
                        code: 'TARGET_USER_SUSPENDED',
                    );
                }

                $developerRole = Role::query()->where('slug', 'developer')->first();
                if (! $developerRole instanceof Role) {
                    throw new RuntimeException('Required "developer" role is missing from the roles table.');
                }

                $lockedProfile->verification_status = DeveloperVerificationStatus::Verified;
                $lockedProfile->verified_by = $lockedActor->id;
                $lockedProfile->verified_at = now();
                $lockedProfile->rejection_reason = null;
                $lockedProfile->save();

                $lockedTargetUser->roles()->syncWithoutDetaching([$developerRole->id]);

                $this->auditLogService->record(
                    action: 'admin.developer_verified',
                    auditable: $lockedProfile,
                    actor: $lockedActor,
                    oldValues: [
                        'verification_status' => DeveloperVerificationStatus::Pending->value,
                    ],
                    newValues: [
                        'verification_status' => DeveloperVerificationStatus::Verified->value,
                        'verified_by' => $lockedActor->id,
                        'verified_at' => $lockedProfile->verified_at?->toIso8601String(),
                        'role_granted' => 'developer',
                    ],
                );
            } else {
                $lockedProfile->verification_status = DeveloperVerificationStatus::Rejected;
                $lockedProfile->verified_by = $lockedActor->id;
                $lockedProfile->verified_at = null;
                $lockedProfile->rejection_reason = $cleanReason;
                $lockedProfile->save();

                $this->auditLogService->record(
                    action: 'admin.developer_rejected',
                    auditable: $lockedProfile,
                    actor: $lockedActor,
                    oldValues: [
                        'verification_status' => DeveloperVerificationStatus::Pending->value,
                    ],
                    newValues: [
                        'verification_status' => DeveloperVerificationStatus::Rejected->value,
                        'verified_by' => $lockedActor->id,
                        'rejection_reason' => $cleanReason,
                    ],
                );
            }

            $lockedProfile->load([
                'user:id,full_name,username,email,account_status',
                'verifier:id,full_name,username',
            ]);

            $targetUserId = (int) $lockedTargetUser->id;
            $studioName = (string) $lockedProfile->studio_name;
            $isApproved = $targetStatus === DeveloperVerificationStatus::Verified;
            DB::afterCommit(function () use ($targetUserId, $studioName, $isApproved): void {
                $this->inAppNotificationService->notifyAccountIfEligible(
                    userId: $targetUserId,
                    eventType: $isApproved ? 'developer_profile_verified' : 'developer_profile_rejected',
                    title: $isApproved ? "Studio Developer Disetujui — {$studioName}" : "Pengajuan Studio Ditolak — {$studioName}",
                    body: $isApproved
                        ? 'Selamat! Profil studio Anda terverifikasi dan kini dapat mengirimkan pengajuan klasifikasi IGRS.'
                        : 'Pengajuan verifikasi studio ditolak. Silakan periksa catatan Administrator dan ajukan pembaruan.',
                    actionUrl: '/developer/register',
                    metadata: ['studio_name' => $studioName, 'verified' => $isApproved],
                );
            });

            return $lockedProfile;
        });
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    private function resubmitRejectedProfile(
        DeveloperProfile $lockedProfile,
        User $lockedUser,
        array $validated,
    ): DeveloperProfile {
        foreach (self::MUTABLE_SUBMISSION_FIELDS as $field) {
            if (array_key_exists($field, $validated)) {
                $lockedProfile->{$field} = $validated[$field];
            }
        }

        $lockedProfile->verification_status = DeveloperVerificationStatus::Pending;
        $lockedProfile->rejection_reason = null;
        $lockedProfile->verified_by = null;
        $lockedProfile->verified_at = null;

        $oldValues = [];
        $newValues = [];

        foreach ($lockedProfile->getDirty() as $attribute => $newValue) {
            $original = $lockedProfile->getOriginal($attribute);
            $oldValues[$attribute] = $original instanceof DeveloperVerificationStatus ? $original->value : $original;
            $newValues[$attribute] = $newValue instanceof DeveloperVerificationStatus ? $newValue->value : $newValue;
        }

        $lockedProfile->save();

        $this->auditLogService->record(
            action: 'developer.profile_resubmitted',
            auditable: $lockedProfile,
            actor: $lockedUser,
            oldValues: $oldValues,
            newValues: $newValues,
        );

        $studioName = (string) $lockedProfile->studio_name;
        $applicantUserId = (int) $lockedUser->id;
        DB::afterCommit(function () use ($studioName, $applicantUserId): void {
            $this->inAppNotificationService->notifyRoles(
                roleSlugs: ['admin'],
                eventType: 'developer_profile_registered',
                title: "Pengajuan Ulang Studio Developer — {$studioName}",
                body: 'Developer memperbarui profil studio yang ditolak dan menunggu verifikasi ulang Administrator.',
                actionUrl: '/admin/developers',
                metadata: ['studio_name' => $studioName, 'resubmitted' => true],
                excludeUserIds: [$applicantUserId],
            );
        });

        return $lockedProfile;
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    private function updateVerifiedContacts(
        DeveloperProfile $lockedProfile,
        User $lockedUser,
        array $validated,
    ): DeveloperProfile {
        $immutableErrors = [];
        foreach (['studio_name', 'country'] as $immutableField) {
            if (array_key_exists($immutableField, $validated)
                && $validated[$immutableField] !== $lockedProfile->{$immutableField}) {
                $immutableErrors[$immutableField] = [
                    "Verified studio {$immutableField} cannot be modified.",
                ];
            }
        }

        if ($immutableErrors !== []) {
            throw ValidationException::withMessages($immutableErrors);
        }

        foreach (self::OPERATIONAL_CONTACT_FIELDS as $field) {
            if (array_key_exists($field, $validated)) {
                $lockedProfile->{$field} = $validated[$field];
            }
        }

        if (! $lockedProfile->isDirty()) {
            return $lockedProfile;
        }

        $dirty = $lockedProfile->getDirty();
        $oldValues = [];
        $newValues = [];

        foreach ($dirty as $attribute => $newValue) {
            $oldValues[$attribute] = $lockedProfile->getOriginal($attribute);
            $newValues[$attribute] = $newValue;
        }

        $lockedProfile->save();

        $this->auditLogService->record(
            action: 'developer.profile_contacts_updated',
            auditable: $lockedProfile,
            actor: $lockedUser,
            oldValues: $oldValues,
            newValues: $newValues,
        );

        return $lockedProfile;
    }

    private function lockAndAssertActiveVerifiedActor(User $user): User
    {
        $lockedUser = User::query()
            ->whereKey($user->id)
            ->lockForUpdate()
            ->first();

        if (! $lockedUser instanceof User) {
            $this->abortJson(
                status: Response::HTTP_FORBIDDEN,
                message: 'User account is unavailable.',
                code: 'ACCOUNT_UNAVAILABLE',
            );
        }

        if ($lockedUser->account_status === AccountStatus::Suspended) {
            $this->abortJson(
                status: Response::HTTP_FORBIDDEN,
                message: 'Your account has been suspended.',
                code: 'ACCOUNT_SUSPENDED',
            );
        }

        if (! $lockedUser->hasVerifiedEmail()) {
            $this->abortJson(
                status: Response::HTTP_FORBIDDEN,
                message: 'Your email address is not verified.',
                code: 'EMAIL_NOT_VERIFIED',
            );
        }

        return $lockedUser;
    }

    private function abortJson(int $status, string $message, string $code): never
    {
        throw new HttpResponseException(response()->json([
            'message' => $message,
            'code' => $code,
        ], $status));
    }
}
