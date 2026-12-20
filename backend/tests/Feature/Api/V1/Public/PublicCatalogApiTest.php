<?php

namespace Tests\Feature\Api\V1\Public;

use App\Enums\AssetType;
use App\Enums\AssetVisibility;
use App\Enums\DeveloperVerificationStatus;
use App\Enums\GameReleaseStatus;
use App\Enums\SubmissionStatus;
use App\Models\ClassificationCategory;
use App\Models\ClassificationIndicator;
use App\Models\DeveloperProfile;
use App\Models\Game;
use App\Models\GameAsset;
use App\Models\GameVersion;
use App\Models\Genre;
use App\Models\Platform;
use App\Models\Submission;
use App\Models\User;
use Database\Seeders\MasterClassificationSeeder;
use Database\Seeders\MasterTaxonomySeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PublicCatalogApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('private');

        $this->seed([
            RoleSeeder::class,
            MasterTaxonomySeeder::class,
            MasterClassificationSeeder::class,
        ]);
    }

    /**
     * @return array{game: Game, version: GameVersion, submission: Submission, cover: GameAsset}
     */
    private function createReleasedClassifiedGame(array $overrides = []): array
    {
        $owner = User::factory()->player()->create();
        $studio = DeveloperProfile::factory()->verified()->create([
            'user_id' => $owner->id,
            'studio_name' => $overrides['studio_name'] ?? 'Studio Nusantara',
            'country' => $overrides['country'] ?? 'Indonesia',
            'contact_email' => 'secret-studio@example.com',
            'contact_phone' => '+62-811-9999-8888',
        ]);

        $category = ClassificationCategory::query()
            ->where('code', $overrides['age_code'] ?? '13+')
            ->firstOrFail();

        $game = Game::factory()->released()->create([
            'developer_profile_id' => $studio->id,
            'official_age_category_id' => $category->id,
            'title' => $overrides['title'] ?? 'Pendekar Khatulistiwa',
            'publisher_name' => $overrides['publisher_name'] ?? 'Nusantara Pub',
            'game_mode' => $overrides['game_mode'] ?? 'single_player',
            'primary_language' => $overrides['primary_language'] ?? 'Indonesian',
            'release_date' => $overrides['release_date'] ?? '2026-12-10',
        ]);

        $genreIds = $overrides['genre_ids'] ?? [Genre::query()->firstOrFail()->id];
        $platformIds = $overrides['platform_ids'] ?? [Platform::query()->firstOrFail()->id];
        $game->genres()->sync($genreIds);
        $game->platforms()->sync($platformIds);

        $version = GameVersion::factory()->create([
            'game_id' => $game->id,
            'version_number' => $overrides['version_number'] ?? '1.0.0',
            'is_published_version' => true,
            'published_at' => now()->subDay(),
        ]);

        $submission = Submission::factory()->create([
            'game_version_id' => $version->id,
            'submitted_by' => $owner->id,
            'attempt_number' => 1,
            'status' => SubmissionStatus::Approved,
            'submitted_at' => now()->subDays(2),
        ]);

        $storageKey = "submissions/{$submission->id}/cover.png";
        Storage::disk('private')->put($storageKey, 'fake-png-bytes');

        $cover = GameAsset::factory()->create([
            'submission_id' => $submission->id,
            'uploaded_by' => $owner->id,
            'asset_type' => AssetType::Cover,
            'visibility' => AssetVisibility::Private,
            'storage_disk' => 'private',
            'storage_key' => $storageKey,
            'original_filename' => 'cover.png',
            'mime_type' => 'image/png',
            'sort_order' => 0,
        ]);

        return compact('game', 'version', 'submission', 'cover');
    }

    public function test_public_catalog_enforces_rule03_visibility_boundary_and_hides_pii(): void
    {
        ['game' => $visibleGame, 'cover' => $visibleCover] = $this->createReleasedClassifiedGame([
            'title' => 'Garuda Taktik 100%',
            'studio_name' => 'Garuda Studio',
        ]);

        $cat13 = ClassificationCategory::query()->where('code', '13+')->firstOrFail();

        // 1. Unreleased despite having category
        $unreleased = Game::factory()->create([
            'title' => 'Secret Unreleased 100%',
            'release_status' => GameReleaseStatus::Unreleased,
            'official_age_category_id' => $cat13->id,
        ]);
        $unrelVer = GameVersion::factory()->create(['game_id' => $unreleased->id, 'is_published_version' => true]);
        Submission::factory()->create(['game_version_id' => $unrelVer->id, 'status' => SubmissionStatus::Approved]);

        // 2. Released without official category
        $unclassified = Game::factory()->released()->create([
            'title' => 'Unclassified Game',
            'official_age_category_id' => null,
        ]);
        $unclassVer = GameVersion::factory()->create(['game_id' => $unclassified->id, 'is_published_version' => true]);
        Submission::factory()->create(['game_version_id' => $unclassVer->id, 'status' => SubmissionStatus::Approved]);

        // 3. Pending, rejected, or soft-deleted studio game marked released
        $pendingStudio = DeveloperProfile::factory()->create(['verification_status' => DeveloperVerificationStatus::Pending]);
        $pendingGame = Game::factory()->released()->create([
            'developer_profile_id' => $pendingStudio->id,
            'official_age_category_id' => $cat13->id,
        ]);
        $pendVer = GameVersion::factory()->create(['game_id' => $pendingGame->id, 'is_published_version' => true]);
        Submission::factory()->create(['game_version_id' => $pendVer->id, 'status' => SubmissionStatus::Approved]);

        $rejectedStudio = DeveloperProfile::factory()->create(['verification_status' => DeveloperVerificationStatus::Rejected]);
        $rejectedGame = Game::factory()->released()->create([
            'developer_profile_id' => $rejectedStudio->id,
            'official_age_category_id' => $cat13->id,
        ]);
        $rejVer = GameVersion::factory()->create(['game_id' => $rejectedGame->id, 'is_published_version' => true]);
        Submission::factory()->create(['game_version_id' => $rejVer->id, 'status' => SubmissionStatus::Approved]);

        $deletedStudio = DeveloperProfile::factory()->verified()->create();
        $deletedStudioGame = Game::factory()->released()->create([
            'developer_profile_id' => $deletedStudio->id,
            'official_age_category_id' => $cat13->id,
        ]);
        $delStudioVer = GameVersion::factory()->create(['game_id' => $deletedStudioGame->id, 'is_published_version' => true]);
        Submission::factory()->create(['game_version_id' => $delStudioVer->id, 'status' => SubmissionStatus::Approved]);
        $deletedStudio->delete();

        // 4. Soft-deleted released game
        ['game' => $deletedGame] = $this->createReleasedClassifiedGame(['title' => 'Deleted Game']);
        $deletedGame->delete();

        // 5. Released game with published version lacking approved submission
        $noApprovedOwner = User::factory()->player()->create();
        $noApprovedGame = Game::factory()->released()->create([
            'official_age_category_id' => $cat13->id,
            'title' => 'Pending Submission Only',
        ]);
        $noAppVer = GameVersion::factory()->create(['game_id' => $noApprovedGame->id, 'is_published_version' => true]);
        Submission::factory()->create([
            'game_version_id' => $noAppVer->id,
            'submitted_by' => $noApprovedOwner->id,
            'status' => SubmissionStatus::UnderEvaluation,
        ]);

        $response = $this->getJson('/api/v1/public/games');
        $response->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $visibleGame->id)
            ->assertJsonPath('data.0.cover_asset_id', $visibleCover->id)
            ->assertJsonPath('data.0.studio.studio_name', 'Garuda Studio')
            ->assertJsonMissingPath('data.0.studio.contact_email')
            ->assertJsonMissingPath('data.0.studio.contact_phone')
            ->assertJsonStructure([
                'data' => [['id', 'title', 'slug', 'official_age_category', 'published_version', 'genres', 'platforms', 'cover_asset_id', 'cover_url']],
                'meta' => ['current_page', 'last_page', 'per_page', 'total'],
                'taxonomies' => ['age_categories', 'genres', 'platforms'],
            ]);

        // Wildcard LIKE search (%) must NOT leak unreleased titles and must escape literal '%'
        $searchWildcard = $this->getJson('/api/v1/public/games?search='.urlencode('100%'));
        $searchWildcard->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $visibleGame->id);

        // Literal '_' in search must NOT match unrelated single character
        $searchUnderscore = $this->getJson('/api/v1/public/games?q='.urlencode('Garuda_Taktik'));
        $searchUnderscore->assertOk()->assertJsonPath('meta.total', 0);
    }

    public function test_public_catalog_isolates_published_v1_from_pending_v2_and_rotates_on_v2_approval(): void
    {
        ['game' => $game, 'version' => $v1, 'cover' => $v1Cover] = $this->createReleasedClassifiedGame([
            'title' => 'Kronik Nusantara',
            'version_number' => '1.0.0',
        ]);

        // Attempt 1 revision_required on v1 should NOT be public cover or streamable
        $attempt1Sub = Submission::factory()->create([
            'game_version_id' => $v1->id,
            'submitted_by' => $v1->game->developerProfile->user_id,
            'attempt_number' => 2,
            'status' => SubmissionStatus::RevisionRequired,
        ]);
        $revKey = "submissions/{$attempt1Sub->id}/rev-cover.png";
        Storage::disk('private')->put($revKey, 'rev-bytes');
        $revAsset = GameAsset::factory()->create([
            'submission_id' => $attempt1Sub->id,
            'asset_type' => AssetType::Cover,
            'storage_key' => $revKey,
        ]);

        // Pending v2.0.0 draft/under_evaluation with cloned cover
        $v2 = GameVersion::factory()->create([
            'game_id' => $game->id,
            'version_number' => '2.0.0',
            'is_published_version' => false,
        ]);
        $v2Sub = Submission::factory()->create([
            'game_version_id' => $v2->id,
            'submitted_by' => $v1->game->developerProfile->user_id,
            'attempt_number' => 1,
            'status' => SubmissionStatus::UnderEvaluation,
        ]);
        $v2Key = "submissions/{$v2Sub->id}/v2-cover.png";
        Storage::disk('private')->put($v2Key, 'v2-bytes');
        $v2Cover = GameAsset::factory()->create([
            'submission_id' => $v2Sub->id,
            'asset_type' => AssetType::Cover,
            'storage_key' => $v2Key,
        ]);

        $this->getJson('/api/v1/public/games')
            ->assertOk()
            ->assertJsonPath('data.0.published_version.version_number', '1.0.0')
            ->assertJsonPath('data.0.cover_asset_id', $v1Cover->id);

        $this->get("/api/v1/public/assets/{$v1Cover->id}")->assertOk();
        $this->getJson("/api/v1/public/assets/{$revAsset->id}")->assertNotFound();
        $this->getJson("/api/v1/public/assets/{$v2Cover->id}")->assertNotFound();

        // Approve and promote v2.0.0 to published version
        $v1->forceFill(['is_published_version' => false])->save();
        $v2->forceFill(['is_published_version' => true, 'published_at' => now()])->save();
        $v2Sub->forceFill(['status' => SubmissionStatus::Approved])->save();

        $this->getJson('/api/v1/public/games')
            ->assertOk()
            ->assertJsonPath('data.0.published_version.version_number', '2.0.0')
            ->assertJsonPath('data.0.cover_asset_id', $v2Cover->id);

        $this->getJson("/api/v1/public/assets/{$v1Cover->id}")->assertNotFound();
        $this->get("/api/v1/public/assets/{$v2Cover->id}")->assertOk();
    }

    public function test_public_catalog_supports_multi_filter_pagination_sorting_and_safe_validation(): void
    {
        $genres = Genre::query()->orderBy('id')->take(2)->get();
        $platforms = Platform::query()->orderBy('id')->take(2)->get();

        ['game' => $g18] = $this->createReleasedClassifiedGame([
            'title' => 'Alpha Arena 18',
            'age_code' => '18+',
            'game_mode' => 'multiplayer',
            'primary_language' => 'English',
            'release_date' => '2026-12-01',
            'genre_ids' => $genres->pluck('id')->all(),
            'platform_ids' => $platforms->pluck('id')->all(),
        ]);

        ['game' => $gSu] = $this->createReleasedClassifiedGame([
            'title' => 'Beta Edukasi SU',
            'age_code' => 'SU',
            'game_mode' => 'single_player',
            'primary_language' => 'Indonesian',
            'release_date' => '2026-12-05',
            'genre_ids' => [$genres[0]->id],
            'platform_ids' => [$platforms[0]->id],
        ]);

        ['game' => $g13] = $this->createReleasedClassifiedGame([
            'title' => 'Gamma Petualang 13',
            'age_code' => '13+',
            'game_mode' => 'both',
            'primary_language' => 'Indonesian',
            'release_date' => '2026-12-12',
            'genre_ids' => [$genres[1]->id],
            'platform_ids' => [$platforms[1]->id],
        ]);

        // OR within age_category (SU,18+), sort min_age_asc without duplicate rows across multi-genre/platform
        $res = $this->getJson('/api/v1/public/games?age_category='.urlencode('SU,18+').'&sort=min_age_asc&genre=');
        $res->assertOk()
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('data.0.id', $gSu->id)
            ->assertJsonPath('data.1.id', $g18->id);

        // AND across dimensions: genre + platform + language + game_mode
        $this->getJson('/api/v1/public/games?genre='.$genres[0]->slug.'&platform='.$platforms[0]->slug.'&language=indonesian&game_mode=single_player')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $gSu->id);

        // Verify oldest, title_asc, and title_desc sort branches cleanly
        $this->getJson('/api/v1/public/games?sort=oldest')
            ->assertOk()
            ->assertJsonPath('data.0.id', $g18->id);
        $this->getJson('/api/v1/public/games?sort=title_asc')
            ->assertOk()
            ->assertJsonPath('data.0.id', $g18->id)
            ->assertJsonPath('data.2.id', $g13->id);
        $this->getJson('/api/v1/public/games?sort=title_desc')
            ->assertOk()
            ->assertJsonPath('data.0.id', $g13->id);

        // Pagination deterministic order (latest: g13 -> gSu -> g18)
        $this->getJson('/api/v1/public/games?sort=latest&per_page=2&page=1')
            ->assertOk()
            ->assertJsonPath('meta.total', 3)
            ->assertJsonPath('meta.last_page', 2)
            ->assertJsonPath('data.0.id', $g13->id)
            ->assertJsonPath('data.1.id', $gSu->id);

        // Malformed query arrays must return clean 422, never 500 TypeError
        $this->getJson('/api/v1/public/games?search[]=hack&age_category[0][x]=1&per_page=99')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['search', 'age_category.0', 'per_page']);
    }

    public function test_public_rating_guide_returns_ordered_categories_indicators_disclaimer_and_synced_stats(): void
    {
        $this->createReleasedClassifiedGame(['age_code' => '7+']);
        // Unreleased game must NOT count toward stats.released_games_count
        $cat7 = ClassificationCategory::query()->where('code', '7+')->firstOrFail();
        Game::factory()->create(['official_age_category_id' => $cat7->id]);

        $inactiveIndicator = ClassificationIndicator::query()->firstOrFail();
        $inactiveIndicator->forceFill(['is_active' => false])->save();

        $res = $this->getJson('/api/v1/public/rating-guide');
        $res->assertOk()
            ->assertJsonPath('data.disclaimer.is_simulation', true)
            ->assertJsonPath('data.stats.released_games_count', 1)
            ->assertJsonPath('data.stats.categories_count', 6)
            ->assertJsonPath('data.categories.0.code', 'SU')
            ->assertJsonPath('data.categories.5.code', '18+');

        $indicatorIds = collect($res->json('data.indicators'))->pluck('id')->all();
        $this->assertNotContains($inactiveIndicator->id, $indicatorIds);
    }

    public function test_public_asset_stream_enforces_true_anti_oracle_and_allows_released_images_only(): void
    {
        ['submission' => $releasedSub, 'cover' => $releasedCover] = $this->createReleasedClassifiedGame();

        // Screenshot on approved released version MUST also stream 200
        $ssKey = "submissions/{$releasedSub->id}/ss.png";
        Storage::disk('private')->put($ssKey, 'ss-bytes');
        $releasedScreenshot = GameAsset::factory()->create([
            'submission_id' => $releasedSub->id,
            'asset_type' => AssetType::Screenshot,
            'storage_key' => $ssKey,
            'mime_type' => 'image/png',
        ]);

        // Gameplay video on SAME released submission MUST return 404 anti-oracle
        $vidKey = "submissions/{$releasedSub->id}/video.mp4";
        Storage::disk('private')->put($vidKey, 'mp4-bytes');
        $releasedVideo = GameAsset::factory()->create([
            'submission_id' => $releasedSub->id,
            'asset_type' => AssetType::GameplayVideo,
            'storage_key' => $vidKey,
            'mime_type' => 'video/mp4',
            'original_filename' => 'video.mp4',
        ]);

        // Unreleased cover MUST return identical 404
        $unrelSub = Submission::factory()->create(['status' => SubmissionStatus::Draft]);
        $unrelKey = "submissions/{$unrelSub->id}/draft.png";
        Storage::disk('private')->put($unrelKey, 'draft-bytes');
        $unrelAsset = GameAsset::factory()->create([
            'submission_id' => $unrelSub->id,
            'asset_type' => AssetType::Cover,
            'storage_key' => $unrelKey,
        ]);

        $this->get("/api/v1/public/assets/{$releasedCover->id}")
            ->assertOk()
            ->assertHeader('X-Content-Type-Options', 'nosniff');

        $this->get("/api/v1/public/assets/{$releasedScreenshot->id}")
            ->assertOk()
            ->assertHeader('X-Content-Type-Options', 'nosniff');

        $missingRes = $this->getJson('/api/v1/public/assets/999999')->assertNotFound();
        $overflowRes = $this->getJson('/api/v1/public/assets/99999999999999999999')->assertNotFound();
        $videoRes = $this->getJson("/api/v1/public/assets/{$releasedVideo->id}")->assertNotFound();
        $draftRes = $this->getJson("/api/v1/public/assets/{$unrelAsset->id}")->assertNotFound();

        $softDeletedAsset = GameAsset::factory()->create([
            'submission_id' => $releasedSub->id,
            'asset_type' => AssetType::Screenshot,
            'storage_key' => $ssKey,
            'mime_type' => 'image/png',
        ]);
        $softDeletedAsset->delete();
        $deletedAssetRes = $this->getJson("/api/v1/public/assets/{$softDeletedAsset->id}")->assertNotFound();

        // Identical anti-oracle JSON responses
        $this->assertSame($missingRes->json(), $overflowRes->json());
        $this->assertSame($missingRes->json(), $videoRes->json());
        $this->assertSame($missingRes->json(), $draftRes->json());
        $this->assertSame($missingRes->json(), $deletedAssetRes->json());
        $missingRes->assertJsonPath('code', 'PUBLIC_ASSET_NOT_FOUND');

        // Non-numeric ID rejected at router
        $this->getJson('/api/v1/public/assets/not-a-number')->assertNotFound();
    }
}
