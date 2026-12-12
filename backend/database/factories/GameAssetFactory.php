<?php

namespace Database\Factories;

use App\Enums\AssetType;
use App\Enums\AssetVisibility;
use App\Models\GameAsset;
use App\Models\Submission;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<GameAsset>
 */
class GameAssetFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $uuid = Str::uuid()->toString();

        return [
            'submission_id' => Submission::factory(),
            'uploaded_by' => User::factory(),
            'asset_type' => AssetType::Screenshot,
            'visibility' => AssetVisibility::Private,
            'storage_disk' => 'private',
            'storage_key' => "games/submissions/{$uuid}.png",
            'original_filename' => 'gameplay_screenshot.png',
            'mime_type' => 'image/png',
            'file_size_bytes' => 245760,
            'sort_order' => 0,
        ];
    }
}
