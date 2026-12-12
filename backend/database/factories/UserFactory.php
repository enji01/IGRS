<?php

namespace Database\Factories;

use App\Enums\AccountStatus;
use App\Models\DeveloperProfile;
use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * @extends Factory<User>
 */
class UserFactory extends Factory
{
    protected static ?string $password;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'full_name' => fake()->name(),
            'username' => Str::lower(fake()->unique()->lexify('user_????????')),
            'email' => fake()->unique()->safeEmail(),
            'email_verified_at' => now(),
            'password' => static::$password ??= Hash::make('password'),
            'profile_picture' => null,
            'account_status' => AccountStatus::Active,
            'remember_token' => Str::random(10),
        ];
    }

    public function unverified(): static
    {
        return $this->state(fn (array $attributes) => [
            'email_verified_at' => null,
        ]);
    }

    public function suspended(): static
    {
        return $this->state(fn (array $attributes) => [
            'account_status' => AccountStatus::Suspended,
        ]);
    }

    public function player(): static
    {
        return $this->afterCreating(function (User $user): void {
            $this->attachRole($user, 'player', 'Player');
        });
    }

    public function verifiedDeveloper(): static
    {
        return $this->afterCreating(function (User $user): void {
            $this->attachRole($user, 'player', 'Player');
            $this->attachRole($user, 'developer', 'Developer');

            DeveloperProfile::factory()->verified()->create([
                'user_id' => $user->id,
                'contact_email' => $user->email,
            ]);
        });
    }

    public function evaluator(): static
    {
        return $this->afterCreating(function (User $user): void {
            $this->attachRole($user, 'evaluator', 'Evaluator');
        });
    }

    public function admin(): static
    {
        return $this->afterCreating(function (User $user): void {
            $this->attachRole($user, 'admin', 'Administrator');
        });
    }

    private function attachRole(User $user, string $slug, string $name): void
    {
        $role = Role::query()->firstOrCreate(
            ['slug' => $slug],
            ['name' => $name],
        );

        $user->roles()->syncWithoutDetaching([$role->id]);
    }
}
