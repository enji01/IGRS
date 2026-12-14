<?php

namespace Tests\Feature\Api\V1\DeveloperSubmission;

use App\Enums\DeveloperVerificationStatus;
use App\Enums\SubmissionStatus;
use App\Models\DeveloperProfile;
use App\Models\Genre;
use App\Models\Platform;
use App\Models\Submission;
use App\Models\User;
use Database\Seeders\MasterClassificationSeeder;
use Database\Seeders\MasterTaxonomySeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DeveloperDraftCrudTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([
            RoleSeeder::class,
            MasterTaxonomySeeder::class,
            MasterClassificationSeeder::class,
        ]);
    }

    public function test_developer_submission_endpoints_require_active_verified_account_and_profile(): void
    {
        $this->getJson('/api/v1/developer/taxonomies')->assertUnauthorized();
        $this->getJson('/api/v1/developer/games')->assertUnauthorized();
        $this->postJson('/api/v1/developer/games', [])->assertUnauthorized();

        $unverified = User::factory()->player()->unverified()->create();
        $suspended = User::factory()->player()->suspended()->create();

        foreach ([$unverified, $suspended] as $blockedUser) {
            app('auth')->forgetGuards();
            $token = $blockedUser->createToken('web')->plainTextToken;

            $this->withToken($token)
                ->postJson('/api/v1/developer/games', [])
                ->assertForbidden();
        }

        app('auth')->forgetGuards();
        $playerWithoutProfile = User::factory()->player()->create();
        $playerToken = $playerWithoutProfile->createToken('web')->plainTextToken;

        $this->withToken($playerToken)
            ->getJson('/api/v1/developer/games')
            ->assertOk()
            ->assertExactJson([
                'data' => [],
                'links' => [
                    'first' => url('/api/v1/developer/games?page=1'),
                    'last' => url('/api/v1/developer/games?page=1'),
                    'prev' => null,
                    'next' => null,
                ],
                'meta' => [
                    'current_page' => 1,
                    'from' => null,
                    'last_page' => 1,
                    'links' => [
                        ['url' => null, 'label' => '&laquo; Previous', 'page' => null, 'active' => false],
                        ['url' => url('/api/v1/developer/games?page=1'), 'label' => '1', 'page' => 1, 'active' => true],
                        ['url' => null, 'label' => 'Next &raquo;', 'page' => null, 'active' => false],
                    ],
                    'path' => url('/api/v1/developer/games'),
                    'per_page' => 15,
                    'to' => null,
                    'total' => 0,
                ],
            ]);

        $this->withToken($playerToken)
            ->postJson('/api/v1/developer/games', [])
            ->assertForbidden()
            ->assertJsonPath('code', 'DEVELOPER_PROFILE_REQUIRED');

        $this->withToken($playerToken)
            ->postJson('/api/v1/developer/games', [
                'title' => 'Unauthorized Studio Draft',
                'description' => 'Deskripsi cukup panjang untuk lolos validasi jika diizinkan.',
                'game_mode' => 'single_player',
                'primary_language' => 'Indonesian',
                'genre_ids' => Genre::query()->take(1)->pluck('id')->all(),
                'platform_ids' => Platform::query()->take(1)->pluck('id')->all(),
            ])
            ->assertForbidden()
            ->assertJsonPath('code', 'DEVELOPER_PROFILE_REQUIRED');
    }

    public function test_taxonomies_returns_deterministically_ordered_active_master_data(): void
    {
        $player = User::factory()->player()->create();
        $token = $player->createToken('web')->plainTextToken;

        $response = $this->withToken($token)
            ->getJson('/api/v1/developer/taxonomies')
            ->assertOk();

        $genres = $response->json('data.genres');
        $platforms = $response->json('data.platforms');
        $indicators = $response->json('data.classification_indicators');

        $genreNames = array_column($genres, 'name');
        $sortedGenreNames = $genreNames;
        sort($sortedGenreNames, SORT_NATURAL | SORT_FLAG_CASE);
        $this->assertSame($sortedGenreNames, $genreNames);

        $platformNames = array_column($platforms, 'name');
        $sortedPlatformNames = $platformNames;
        sort($sortedPlatformNames, SORT_NATURAL | SORT_FLAG_CASE);
        $this->assertSame($sortedPlatformNames, $platformNames);

        $indicatorOrders = array_column($indicators, 'sort_order');
        $sortedOrders = $indicatorOrders;
        sort($sortedOrders);
        $this->assertSame($sortedOrders, $indicatorOrders);
        $this->assertNotEmpty($indicators[0]['default_min_age_category']['code'] ?? null);
    }

    public function test_pending_developer_can_create_list_view_update_and_hard_delete_draft_without_spoofing(): void
    {
        $pendingUser = User::factory()->player()->create();
        $pendingProfile = DeveloperProfile::factory()->create([
            'user_id' => $pendingUser->id,
            'verification_status' => DeveloperVerificationStatus::Pending,
        ]);

        $otherDeveloper = User::factory()->verifiedDeveloper()->create();
        $otherDeveloper->loadMissing('developerProfile');

        $genreIds = Genre::query()->orderBy('name')->take(2)->pluck('id')->all();
        $platformIds = Platform::query()->orderBy('name')->take(2)->pluck('id')->all();
        $token = $pendingUser->createToken('web')->plainTextToken;

        // 1. Create Draft while studio is still pending (RULE-07) & attempt payload spoofing.
        $createResponse = $this->withToken($token)
            ->postJson('/api/v1/developer/games', [
                'title' => '  Laskar Majapahit  ',
                'description' => 'Game strategi sejarah Nusantara untuk kategori semua umur hingga remaja.',
                'publisher_name' => '  Studio Nusantara ',
                'game_mode' => 'single_player',
                'primary_language' => 'Indonesian',
                'genre_ids' => $genreIds,
                'platform_ids' => $platformIds,
                'version_number' => '1.0.0',
                'changelog' => 'Versi awal draft',
                // Attempt spoofing server-controlled columns
                'developer_profile_id' => $otherDeveloper->developerProfile->id,
                'status' => SubmissionStatus::Approved->value,
                'release_status' => 'released',
                'attempt_number' => 99,
            ]);

        $createResponse->assertCreated()
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.attempt_number', 1)
            ->assertJsonPath('data.game_version.version_number', '1.0.0')
            ->assertJsonPath('data.game_version.update_type', 'initial_release')
            ->assertJsonPath('data.game_version.game.title', 'Laskar Majapahit')
            ->assertJsonPath('data.game_version.game.slug', 'laskar-majapahit')
            ->assertJsonPath('data.game_version.game.developer_profile_id', $pendingProfile->id)
            ->assertJsonPath('data.game_version.game.release_status', 'unreleased');

        $submissionId = (int) $createResponse->json('data.id');
        $gameId = (int) $createResponse->json('data.game_version.game.id');

        // 2. List & filter via GET /api/v1/developer/games
        $this->withToken($token)
            ->getJson('/api/v1/developer/games?status=draft&per_page=10')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $gameId)
            ->assertJsonPath('data.0.latest_submission.id', $submissionId)
            ->assertJsonPath('data.0.latest_submission.status', 'draft');

        $this->withToken($token)
            ->getJson('/api/v1/developer/games?status=submitted')
            ->assertOk()
            ->assertJsonCount(0, 'data');

        // 3. Cross-tenant IDOR attempt by another verified developer must receive 403
        app('auth')->forgetGuards();
        $otherToken = $otherDeveloper->createToken('web')->plainTextToken;
        $this->withToken($otherToken)->getJson("/api/v1/developer/submissions/{$submissionId}")->assertForbidden();
        $this->withToken($otherToken)->patchJson("/api/v1/developer/submissions/{$submissionId}", [
            'title' => 'Hijacked Title',
        ])->assertForbidden();
        $this->withToken($otherToken)->deleteJson("/api/v1/developer/submissions/{$submissionId}")->assertForbidden();

        // 4. Owner updates draft metadata (whereKeyNot prevents self-slug collision)
        app('auth')->forgetGuards();
        $this->withToken($token)
            ->patchJson("/api/v1/developer/submissions/{$submissionId}", [
                'title' => 'Laskar Majapahit',
                'game_mode' => 'both',
                'changelog' => 'Revisi metadata draft',
            ])
            ->assertOk()
            ->assertJsonPath('data.game_version.game.slug', 'laskar-majapahit')
            ->assertJsonPath('data.game_version.game.game_mode', 'both')
            ->assertJsonPath('data.game_version.changelog', 'Revisi metadata draft');

        // 5. Hard Delete Draft removes game/version/submission & records audit log
        $this->withToken($token)
            ->deleteJson("/api/v1/developer/submissions/{$submissionId}")
            ->assertOk();

        $this->assertDatabaseMissing('submissions', ['id' => $submissionId]);
        $this->assertDatabaseMissing('games', ['id' => $gameId]);
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $pendingUser->id,
            'action' => 'developer.draft_deleted',
            'auditable_id' => $submissionId,
        ]);

        // 6. Whitespace version_number defaults cleanly to 1.0.0; PATCH on submitted returns 409 SUBMISSION_LOCKED
        $whitespaceDraft = $this->withToken($token)
            ->postJson('/api/v1/developer/games', [
                'title' => 'Garuda Skyward',
                'description' => 'Simulasi penerbangan nusantara dengan kontrol responsif dan edukatif.',
                'game_mode' => 'single_player',
                'primary_language' => 'Indonesian',
                'genre_ids' => $genreIds,
                'platform_ids' => $platformIds,
                'version_number' => '   ',
            ])
            ->assertCreated()
            ->assertJsonPath('data.game_version.version_number', '1.0.0');

        $lockedSubmission = Submission::query()->findOrFail((int) $whitespaceDraft->json('data.id'));
        $lockedSubmission->status = SubmissionStatus::Submitted;
        $lockedSubmission->submitted_at = now();
        $lockedSubmission->save();

        $this->withToken($token)
            ->patchJson("/api/v1/developer/submissions/{$lockedSubmission->id}", [
                'title' => 'Should Be Locked',
            ])
            ->assertStatus(409)
            ->assertJsonPath('code', 'SUBMISSION_LOCKED');
    }
}
