<?php

namespace Database\Factories;

use App\Enums\VersionUpdateType;
use App\Models\Game;
use App\Models\GameVersion;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<GameVersion>
 */
class GameVersionFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'game_id' => Game::factory(),
            'version_number' => '1.0.'.fake()->unique()->numberBetween(0, 999),
            'update_type' => VersionUpdateType::InitialRelease,
            'changelog' => 'Initial game build submission.',
            'is_published_version' => false,
            'published_at' => null,
        ];
    }
}
