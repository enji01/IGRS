<?php

namespace Database\Factories;

use App\Enums\ContentSeverity;
use App\Models\ClassificationIndicator;
use App\Models\Evaluation;
use App\Models\EvaluationDetail;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<EvaluationDetail>
 */
class EvaluationDetailFactory extends Factory
{
    protected $model = EvaluationDetail::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'evaluation_id' => Evaluation::factory(),
            'indicator_id' => ClassificationIndicator::query()->value('id') ?? 1,
            'is_present' => false,
            'severity' => ContentSeverity::None,
            'evaluator_notes' => null,
        ];
    }
}
