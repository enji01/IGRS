<?php

namespace Database\Factories;

use App\Enums\SubmissionStatus;
use App\Models\GameVersion;
use App\Models\Submission;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Submission>
 */
class SubmissionFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'game_version_id' => GameVersion::factory(),
            'parent_submission_id' => null,
            'submitted_by' => User::factory(),
            'attempt_number' => 1,
            'status' => SubmissionStatus::Draft,
            'submitted_at' => null,
        ];
    }
}
