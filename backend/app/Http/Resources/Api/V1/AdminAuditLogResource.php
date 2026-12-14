<?php

namespace App\Http\Resources\Api\V1;

use App\Enums\AuditActorType;
use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin AuditLog
 */
class AdminAuditLogResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'actor_id' => $this->actor_id,
            'actor_type' => $this->actor_type instanceof AuditActorType
                ? $this->actor_type->value
                : $this->actor_type,
            'actor_email' => $this->actor_email,
            'actor_role' => $this->actor_role,
            'actor' => $this->whenLoaded('actor', function (): ?array {
                if (! $this->actor instanceof User) {
                    return null;
                }

                return [
                    'id' => $this->actor->id,
                    'full_name' => $this->actor->full_name,
                    'username' => $this->actor->username,
                ];
            }),
            'action' => $this->action,
            'auditable_type' => $this->auditable_type,
            'auditable_id' => $this->auditable_id,
            'old_values' => is_array($this->old_values)
                ? AuditLog::sanitizeValues($this->old_values)
                : null,
            'new_values' => is_array($this->new_values)
                ? AuditLog::sanitizeValues($this->new_values)
                : null,
            'ip_address' => $this->ip_address,
            'user_agent' => $this->user_agent,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
