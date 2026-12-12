<?php

namespace Database\Factories;

use App\Models\ContentDeclaration;
use App\Models\Submission;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ContentDeclaration>
 */
class ContentDeclarationFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'submission_id' => Submission::factory(),
            'declared_by' => User::factory(),
            'additional_notes' => 'Developer self-declaration for age classification.',
            'confirmed_accurate' => true,
            'declared_at' => now(),
        ];
    }
}
