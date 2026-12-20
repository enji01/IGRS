<?php

namespace Database\Factories;

use App\Models\CommunityRating;
use App\Models\Game;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<CommunityRating>
 */
class CommunityRatingFactory extends Factory
{
    protected $model = CommunityRating::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $g = fake()->numberBetween(3, 5);
        $v = fake()->numberBetween(3, 5);
        $a = fake()->numberBetween(3, 5);
        $s = fake()->numberBetween(3, 5);
        $val = fake()->numberBetween(3, 5);

        return [
            'game_id' => Game::factory()->released(),
            'user_id' => User::factory()->player(),
            'gameplay_rating' => $g,
            'visuals_rating' => $v,
            'audio_rating' => $a,
            'story_rating' => $s,
            'value_rating' => $val,
            'overall_rating' => round(($g + $v + $a + $s + $val) / 5, 2),
            'review_title' => fake()->sentence(3),
            'review_body' => fake()->paragraph(2),
        ];
    }
}
