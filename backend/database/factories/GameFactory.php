<?php

namespace Database\Factories;

use App\Enums\GameReleaseStatus;
use App\Models\DeveloperProfile;
use App\Models\Game;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Game>
 */
class GameFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $title = fake()->unique()->words(3, true);

        return [
            'developer_profile_id' => DeveloperProfile::factory()->verified(),
            'official_age_category_id' => null,
            'title' => Str::title($title),
            'slug' => Str::slug($title).'-'.fake()->unique()->numerify('####'),
            'description' => fake()->paragraph(2),
            'publisher_name' => fake()->company(),
            'game_mode' => 'single_player',
            'primary_language' => 'Indonesian',
            'release_status' => GameReleaseStatus::Unreleased,
            'release_date' => null,
        ];
    }

    public function released(): static
    {
        return $this->state(fn (array $attributes) => [
            'release_status' => GameReleaseStatus::Released,
            'release_date' => now()->toDateString(),
        ]);
    }
}
