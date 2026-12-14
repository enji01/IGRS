<?php

namespace App\Http\Resources\Api\V1;

use App\Models\GameAsset;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin GameAsset
 */
class GameAssetResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'submission_id' => $this->submission_id,
            'asset_type' => $this->asset_type->value,
            'visibility' => $this->visibility->value,
            'original_filename' => $this->original_filename,
            'mime_type' => $this->mime_type,
            'file_size_bytes' => $this->file_size_bytes,
            'sort_order' => $this->sort_order,
            'stream_url' => url("/api/v1/assets/{$this->id}"),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
