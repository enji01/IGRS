<?php

namespace Database\Factories;

use App\Models\AiResult;
use App\Models\Submission;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<AiResult>
 */
class AiResultFactory extends Factory
{
    protected $model = AiResult::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'submission_id' => Submission::factory(),
            'recommended_category_id' => null,
            'recommended_age_code' => '13+',
            'status' => 'completed',
            'overall_confidence' => 0.85,
            'ai_provider' => 'heuristic',
            'ai_model_version' => 'igrs-heuristic-v1',
            'uncertainty_notes' => 'Hasil AI bersifat rekomendasi pra-rating internal.',
            'requires_human_review' => true,
            'findings' => [],
            'raw_response_meta' => null,
            'analyzed_at' => now(),
        ];
    }
}
