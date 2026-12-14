<?php

namespace Tests\Feature\Database;

use App\Enums\AssetType;
use App\Enums\AssetVisibility;
use App\Enums\ContentSeverity;
use App\Enums\SubmissionStatus;
use App\Models\ClassificationIndicator;
use App\Models\ContentDeclaration;
use App\Models\DeclarationDetail;
use App\Models\Game;
use App\Models\GameAsset;
use App\Models\GameVersion;
use App\Models\Submission;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class CoreSchemaIntegrityTest extends TestCase
{
    use RefreshDatabase;

    public function test_core_ep1_and_laravel_system_tables_exist(): void
    {
        $expectedTables = [
            'users',
            'password_reset_tokens',
            'sessions',
            'cache',
            'jobs',
            'roles',
            'user_roles',
            'developer_profiles',
            'classification_categories',
            'classification_indicators',
            'genres',
            'platforms',
            'games',
            'game_genre',
            'game_platform',
            'game_versions',
            'submissions',
            'game_assets',
            'content_declarations',
            'declaration_details',
            'audit_logs',
        ];

        foreach ($expectedTables as $table) {
            $this->assertTrue(Schema::hasTable($table), "Expected table [{$table}] does not exist.");
        }
    }

    public function test_users_table_uses_full_name_username_soft_deletes_and_unique_constraints(): void
    {
        $this->assertTrue(Schema::hasColumns('users', [
            'id',
            'full_name',
            'username',
            'email',
            'email_verified_at',
            'password',
            'profile_picture',
            'account_status',
            'deleted_at',
        ]));
        $this->assertFalse(Schema::hasColumn('users', 'name'));

        $user = User::factory()->player()->create([
            'username' => 'raka_dev',
            'email' => 'raka@example.test',
        ]);
        $user->delete();
        $this->assertSoftDeleted('users', ['id' => $user->id]);

        $this->expectException(QueryException::class);
        User::factory()->player()->create([
            'username' => 'raka_dev',
            'email' => 'other@example.test',
        ]);
    }

    public function test_audit_chain_enforces_on_delete_restrict_and_soft_deletes(): void
    {
        $developer = User::factory()->verifiedDeveloper()->create();
        $developer->loadMissing('developerProfile');
        $game = Game::factory()->for($developer->developerProfile)->create();
        $version = GameVersion::factory()->for($game)->create(['version_number' => '1.0.0']);
        $submission = Submission::factory()
            ->for($version)
            ->for($developer, 'submitter')
            ->create(['attempt_number' => 1]);
        GameAsset::factory()
            ->for($submission)
            ->for($developer, 'uploader')
            ->create([
                'asset_type' => AssetType::Screenshot,
                'visibility' => AssetVisibility::Private,
            ]);

        try {
            DB::table('games')->where('id', $game->id)->delete();
            $this->fail('Expected MySQL ON DELETE RESTRICT to block physical deletion of parent game.');
        } catch (QueryException) {
            $this->assertDatabaseHas('games', ['id' => $game->id]);
        }

        $game->delete();
        $this->assertSoftDeleted('games', ['id' => $game->id]);
    }

    public function test_version_and_submission_attempt_uniqueness_and_declaration_normalization(): void
    {
        $developer = User::factory()->verifiedDeveloper()->create();
        $developer->loadMissing('developerProfile');
        $game = Game::factory()->for($developer->developerProfile)->create();
        $version = GameVersion::factory()->for($game)->create(['version_number' => '1.0.0']);

        $attemptOne = Submission::factory()
            ->for($version)
            ->for($developer, 'submitter')
            ->create([
                'attempt_number' => 1,
                'status' => SubmissionStatus::RevisionRequired,
            ]);

        $attemptTwo = Submission::factory()
            ->for($version)
            ->for($developer, 'submitter')
            ->create([
                'attempt_number' => 2,
                'parent_submission_id' => $attemptOne->id,
                'status' => SubmissionStatus::Draft,
            ]);

        $this->assertSame($attemptOne->id, $attemptTwo->parent_submission_id);

        $indicator = ClassificationIndicator::create([
            'code' => 'violence_test',
            'name' => 'Kekerasan Uji',
            'description' => 'Indikator uji normalisasi deklarasi.',
            'sort_order' => 99,
            'is_active' => true,
        ]);

        $declaration = ContentDeclaration::create([
            'submission_id' => $attemptTwo->id,
            'declared_by' => $developer->id,
            'confirmed_accurate' => true,
            'declared_at' => now(),
        ]);

        DeclarationDetail::create([
            'content_declaration_id' => $declaration->id,
            'indicator_id' => $indicator->id,
            'is_present' => true,
            'severity' => ContentSeverity::Mild,
        ]);

        $this->expectException(QueryException::class);
        DeclarationDetail::create([
            'content_declaration_id' => $declaration->id,
            'indicator_id' => $indicator->id,
            'is_present' => false,
            'severity' => ContentSeverity::None,
        ]);
    }
}
