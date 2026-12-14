<?php

namespace Database\Factories;

use App\Models\RatingDecision;
use App\Models\Submission;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<RatingDecision>
 */
class RatingDecisionFactory extends Factory
{
    protected $model = RatingDecision::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'submission_id' => Submission::factory(),
            'evaluation_id' => null,
            'decided_by' => User::factory()->evaluator(),
            'decision' => 'revision_required',
            'age_category_id' => null,
            'decision_reason' => 'Memerlukan penyesuaian deklarasi dan kejelasan bukti konten.',
            'ai_agreed' => null,
            'decided_at' => now(),
        ];
    }
}
