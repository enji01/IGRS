<?php

namespace App\Http\Resources\Api\V1;

use App\Models\DeveloperProfile;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin DeveloperProfile
 */
class DeveloperProfileResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $isAdminContext = $request->routeIs('api.v1.admin.*');

        return [
            'id' => $this->id,
            'user_id' => $this->user_id,
            'studio_name' => $this->studio_name,
            'country' => $this->country,
            'website_url' => $this->website_url,
            'contact_email' => $this->contact_email,
            'contact_phone' => $this->contact_phone,
            'supporting_document_note' => $this->supporting_document_note,
            'verification_status' => $this->verification_status->value,
            'verified_at' => $this->verified_at?->toIso8601String(),
            'rejection_reason' => $this->rejection_reason,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            $this->mergeWhen($isAdminContext, fn (): array => [
                'verified_by' => $this->verified_by,
                'user' => $this->whenLoaded('user', function (): ?array {
                    if (! $this->user instanceof User) {
                        return null;
                    }

                    return [
                        'id' => $this->user->id,
                        'full_name' => $this->user->full_name,
                        'username' => $this->user->username,
                        'email' => $this->user->email,
                        'account_status' => $this->user->account_status->value,
                    ];
                }),
                'verifier' => $this->whenLoaded('verifier', function (): ?array {
                    if (! $this->verifier instanceof User) {
                        return null;
                    }

                    return [
                        'id' => $this->verifier->id,
                        'full_name' => $this->verifier->full_name,
                        'username' => $this->verifier->username,
                    ];
                }),
            ]),
        ];
    }
}
