<?php

namespace Tests\Feature\Database;

use App\Enums\DeveloperVerificationStatus;
use App\Models\ClassificationCategory;
use App\Models\ClassificationIndicator;
use App\Models\Genre;
use App\Models\Platform;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Database\Seeders\MasterClassificationSeeder;
use Database\Seeders\MasterTaxonomySeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MasterAndDemoSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_master_seeders_create_six_igrs_categories_indicators_and_roles_idempotently(): void
    {
        $this->seed(RoleSeeder::class);
        $this->seed(MasterClassificationSeeder::class);
        $this->seed(MasterTaxonomySeeder::class);

        // Run a second time to verify strict idempotency
        $this->seed(RoleSeeder::class);
        $this->seed(MasterClassificationSeeder::class);
        $this->seed(MasterTaxonomySeeder::class);

        $this->assertSame(6, ClassificationCategory::count());
        $this->assertEqualsCanonicalizing(
            ['SU', '3+', '7+', '13+', '15+', '18+'],
            ClassificationCategory::query()->pluck('code')->all(),
        );

        $this->assertGreaterThanOrEqual(8, ClassificationIndicator::count());
        $this->assertSame(4, Role::count());
        $this->assertEqualsCanonicalizing(
            ['player', 'developer', 'evaluator', 'admin'],
            Role::query()->pluck('slug')->all(),
        );
        $this->assertGreaterThanOrEqual(5, Genre::count());
        $this->assertGreaterThanOrEqual(4, Platform::count());
    }

    public function test_database_seeder_creates_demo_accounts_and_verified_developer_profile_idempotently(): void
    {
        $this->seed(DatabaseSeeder::class);
        $firstUserCount = User::count();

        // Soft-delete developer user & profile, then re-run seeder to confirm recovery without duplicate entry
        $demoDeveloper = User::query()
            ->with('developerProfile')
            ->whereHas('roles', fn ($q) => $q->where('slug', 'developer'))
            ->firstOrFail();
        $demoDeveloper->developerProfile?->delete();
        $demoDeveloper->delete();

        $this->seed(DatabaseSeeder::class);
        $this->assertSame($firstUserCount, User::count());
        $this->assertDatabaseMissing('users', ['email' => 'test@example.com']);

        $restoredDeveloper = User::query()
            ->with(['roles', 'developerProfile'])
            ->whereHas('roles', fn ($q) => $q->where('slug', 'developer'))
            ->first();

        $this->assertNotNull($restoredDeveloper);
        $this->assertTrue($restoredDeveloper->hasRole('PLAYER'));
        $this->assertTrue($restoredDeveloper->hasRole('developer'));
        $this->assertNotNull($restoredDeveloper->developerProfile);
        $this->assertSame(
            DeveloperVerificationStatus::Verified,
            $restoredDeveloper->developerProfile->verification_status,
        );
    }
}
