<?php

namespace App\Models;

use App\Enums\AssetType;
use App\Enums\AssetVisibility;
use Database\Factories\GameAssetFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable([
    'asset_type',
    'original_filename',
    'mime_type',
    'file_size_bytes',
    'sort_order',
])]
class GameAsset extends Model
{
    /** @use HasFactory<GameAssetFactory> */
    use HasFactory, SoftDeletes;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'asset_type' => AssetType::class,
            'visibility' => AssetVisibility::class,
            'file_size_bytes' => 'integer',
            'sort_order' => 'integer',
        ];
    }

    public function submission(): BelongsTo
    {
        return $this->belongsTo(Submission::class);
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }
}
