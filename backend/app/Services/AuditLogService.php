<?php

namespace App\Services;

use App\Enums\AuditActorType;
use App\Models\AuditLog;
use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;

/**
 * Centralized append-only writer for audit_logs across HTTP and background contexts.
 */
class AuditLogService
{
    /**
     * Persist an immutable audit log record inside the active transaction boundary.
     *
     * @param  array<string, mixed>  $oldValues
     * @param  array<string, mixed>  $newValues
     * @param  array<string, mixed>  $metadata
     */
    public function record(
        string $action,
        Model $auditable,
        ?User $actor = null,
        array $oldValues = [],
        array $newValues = [],
        array $metadata = [],
    ): AuditLog {
        $actorRole = null;

        if ($actor instanceof User) {
            $actor->loadMissing('roles:id,slug');

            $slugs = $actor->roles
                ->map(fn (Role $role): string => strtolower($role->slug))
                ->filter()
                ->unique()
                ->sort()
                ->values();

            $actorRole = $slugs->isNotEmpty() ? $slugs->implode(',') : null;
        }

        $request = app()->bound('request') ? request() : null;

        $ipAddress = array_key_exists('ip_address', $metadata)
            ? $metadata['ip_address']
            : $request?->ip();

        $userAgent = array_key_exists('user_agent', $metadata)
            ? $metadata['user_agent']
            : $request?->userAgent();

        return AuditLog::create([
            'actor_id' => $actor?->getKey(),
            'actor_type' => $actor instanceof User ? AuditActorType::Human : AuditActorType::System,
            'actor_email' => $actor?->email,
            'actor_role' => $actorRole,
            'action' => $action,
            'auditable_type' => $auditable->getMorphClass(),
            'auditable_id' => $auditable->getKey(),
            'old_values' => $oldValues !== [] ? $oldValues : null,
            'new_values' => $newValues !== [] ? $newValues : null,
            'ip_address' => is_string($ipAddress) ? $ipAddress : null,
            'user_agent' => is_string($userAgent) ? $userAgent : null,
        ]);
    }
}
