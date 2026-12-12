<?php

namespace Database\Factories;

use App\Enums\DeveloperVerificationStatus;
use App\Models\DeveloperProfile;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<DeveloperProfile>
 */
class DeveloperProfileFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'user_id' => User::factory(),
            'studio_name' => fake()->company().' Interactive',
            'country' => 'Indonesia',
            'website_url' => fake()->url(),
            'contact_email' => fake()->unique()->companyEmail(),
            'contact_phone' => fake()->phoneNumber(),
            'supporting_document_note' => 'Studio registration verification document.',
            'verification_status' => DeveloperVerificationStatus::Pending,
            'verified_by' => null,
            'verified_at' => null,
            'rejection_reason' => null,
        ];
    }

    public function verified(): static
    {
        return $this->state(fn (array $attributes) => [
            'verification_status' => DeveloperVerificationStatus::Verified,
            'verified_at' => now(),
        ]);
    }
}
