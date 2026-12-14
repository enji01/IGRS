<?php

namespace Tests\Unit\Services;

use App\Enums\AssetType;
use App\Models\ClassificationCategory;
use App\Models\ClassificationIndicator;
use App\Models\GameAsset;
use App\Services\AiPreRatingService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class AiPreRatingServiceTest extends TestCase
{
    use RefreshDatabase;

    public function test_sanitize_findings_filters_unknown_indicators_and_cross_submission_assets(): void
    {
        $violence = ClassificationIndicator::query()->create([
            'code' => 'violence',
            'name' => 'Kekerasan',
            'description' => 'Pertarungan',
            'sort_order' => 1,
            'is_active' => true,
        ]);

        $service = app(AiPreRatingService::class);
        $validAssetIds = [101, 102];
        $allowedIndicatorCodes = [$violence->code];

        $sanitized = $service->sanitizeFindings([
            [
                'indicator_code' => 'violence',
                'detected' => true,
                'severity' => 'moderate',
                'confidence_score' => 1.45,
                'evidence_asset_ids' => [101, 999999, 101],
                'notes' => 'Pertarungan pedang.',
            ],
            [
                'indicator_code' => 'hallucinated_indicator',
                'detected' => true,
                'severity' => 'strong',
                'confidence_score' => 0.9,
                'evidence_asset_ids' => [102],
                'notes' => 'Should be stripped.',
            ],
        ], $allowedIndicatorCodes, $validAssetIds);

        $this->assertCount(1, $sanitized);
        $this->assertSame('violence', $sanitized[0]['indicator_code']);
        $this->assertSame(1.0, $sanitized[0]['confidence_score']);
        $this->assertSame([101], $sanitized[0]['evidence_asset_ids']);
    }

    public function test_build_screenshot_payload_enforces_cumulative_byte_budget_and_tracks_skipped_types(): void
    {
        Storage::fake('private');
        config()->set('services.ai.max_screenshots', 6);
        config()->set('services.ai.max_image_bytes', 200);
        config()->set('services.ai.max_total_image_bytes', 250);

        Storage::disk('private')->put('submissions/1/s1.png', str_repeat('A', 150));
        Storage::disk('private')->put('submissions/1/s2.png', str_repeat('B', 150));
        Storage::disk('private')->put('submissions/1/s3.png', str_repeat('C', 250));

        $makeAsset = static function (int $id, AssetType $type, string $key, string $filename, string $mime): GameAsset {
            $asset = new GameAsset;
            $asset->forceFill([
                'asset_type' => $type,
                'storage_disk' => 'private',
                'storage_key' => $key,
                'original_filename' => $filename,
                'mime_type' => $mime,
            ]);
            $asset->id = $id;

            return $asset;
        };

        $assets = collect([
            $makeAsset(11, AssetType::Screenshot, 'submissions/1/s1.png', 's1.png', 'image/png'),
            $makeAsset(12, AssetType::Screenshot, 'submissions/1/s2.png', 's2.png', 'image/png'),
            $makeAsset(13, AssetType::Screenshot, 'submissions/1/s3.png', 's3.png', 'image/png'),
            $makeAsset(14, AssetType::GameplayVideo, 'submissions/1/trailer.mp4', 'trailer.mp4', 'video/mp4'),
        ]);

        $service = app(AiPreRatingService::class);
        $prepared = $service->prepareScreenshotInputs($assets);

        $this->assertCount(1, $prepared['screenshots']);
        $this->assertSame(11, $prepared['screenshots'][0]['asset_id']);
        $this->assertContains('video', $prepared['skipped_asset_types']);
        $this->assertContains('oversized_screenshot', $prepared['skipped_asset_types']);
    }

    public function test_sanitize_error_message_scrubs_secrets_and_truncates(): void
    {
        config()->set('services.ai.token', 'super-secret-token-value');
        $service = app(AiPreRatingService::class);

        $raw = 'Error connecting with X-Internal-Service-Token: super-secret-token-value '.str_repeat('x', 2500);
        $clean = $service->sanitizeErrorMessage($raw);

        $this->assertStringNotContainsString('super-secret-token-value', $clean);
        $this->assertLessThanOrEqual(2000, mb_strlen($clean));

        ClassificationCategory::query()->create([
            'code' => '13+',
            'name' => '13 Tahun Ke Atas',
            'min_age' => 13,
            'description' => 'Remaja',
            'sort_order' => 4,
            'is_active' => true,
        ]);
        $this->assertNotNull($service->resolveCategoryByCode('13+'));
    }
}
