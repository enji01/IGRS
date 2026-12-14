<?php

namespace Database\Factories;

use App\Models\Evaluation;
use App\Models\Submission;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Evaluation>
 */
class EvaluationFactory extends Factory
{
    protected $model = Evaluation::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'submission_id' => Submission::factory(),
            'evaluator_id' => User::factory()->evaluator(),
            'recommended_category_id' => null,
            'assessment_summary' => fake()->sentence(),
            'started_at' => now(),
            'completed_at' => null,
        ];
    }
}
