<?php

namespace Database\Factories;

use App\Models\AiJobLog;
use App\Models\Submission;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<AiJobLog>
 */
class AiJobLogFactory extends Factory
{
    protected $model = AiJobLog::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'submission_id' => Submission::factory(),
            'job_uuid' => Str::uuid()->toString(),
            'attempt_number' => 1,
            'status' => 'succeeded',
            'provider' => 'heuristic',
            'model_version' => 'igrs-heuristic-v1',
            'http_status' => 200,
            'latency_ms' => 120,
            'error_code' => null,
            'error_message' => null,
            'started_at' => now()->subSecond(),
            'finished_at' => now(),
        ];
    }
}
