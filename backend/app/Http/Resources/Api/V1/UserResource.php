<?php

namespace App\Http\Resources\Api\V1;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin User
 */
class UserResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'full_name' => $this->full_name,
            'username' => $this->username,
            'email' => $this->email,
            'profile_picture' => $this->profile_picture,
            'account_status' => $this->account_status->value,
            'email_verified_at' => $this->email_verified_at?->toIso8601String(),
            'roles' => RoleResource::collection($this->whenLoaded('roles')),
            'developer_profile' => $this->whenLoaded('developerProfile', function (): ?array {
                if ($this->developerProfile === null) {
                    return null;
                }

                return [
                    'id' => $this->developerProfile->id,
                    'studio_name' => $this->developerProfile->studio_name,
                    'verification_status' => $this->developerProfile->verification_status->value,
                    'verified_at' => $this->developerProfile->verified_at?->toIso8601String(),
                ];
            }),
            'created_at' => $this->created_at?->toIso8601String(),
            'deleted_at' => $this->when(
                $request->routeIs('api.v1.admin.*'),
                fn (): ?string => $this->deleted_at?->toIso8601String(),
            ),
        ];
    }
}
