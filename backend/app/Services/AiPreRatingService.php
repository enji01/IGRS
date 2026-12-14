<?php

namespace App\Services;

use App\Enums\AssetType;
use App\Enums\ContentSeverity;
use App\Enums\SubmissionStatus;
use App\Exceptions\NonRetryableAiException;
use App\Models\AiJobLog;
use App\Models\AiResult;
use App\Models\AuditLog;
use App\Models\ClassificationCategory;
use App\Models\ClassificationIndicator;
use App\Models\GameAsset;
use App\Models\Submission;
use App\Models\User;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * Orchestrates async AI pre-rating analysis (Laravel Queue -> Python FastAPI) and RULE-04 fallback.
 */
class AiPreRatingService
{
    private const SYSTEM_AUDIT_METADATA = [
        'ip_address' => null,
        'user_agent' => 'igrs-ai-worker',
    ];

    public function __construct(
        private readonly SubmissionStateMachine $stateMachine,
        private readonly AuditLogService $auditLogService,
        private readonly InAppNotificationService $inAppNotificationService,
    ) {}

    public function processSubmission(int $submissionId, string $jobUuid, int $attemptNumber): void
    {
        $startedAt = now();
        $log = $this->createProcessingLog($submissionId, $jobUuid, $attemptNumber, $startedAt);

        $startedHr = hrtime(true);

        try {
            $shouldAnalyze = DB::transaction(function () use ($submissionId): bool {
                $locked = Submission::query()->whereKey($submissionId)->lockForUpdate()->first();
                if (! $locked instanceof Submission) {
                    return false;
                }

                $initialStatus = $locked->status;

                if ($locked->status === SubmissionStatus::Submitted) {
                    $this->stateMachine->assertTransition($locked->status, SubmissionStatus::Validation);
                    $locked->status = SubmissionStatus::Validation;
                    $locked->save();
                }

                if ($locked->status === SubmissionStatus::Validation) {
                    $this->stateMachine->assertTransition($locked->status, SubmissionStatus::AiAnalysis);
                    $locked->status = SubmissionStatus::AiAnalysis;
                    $locked->save();

                    $this->auditLogService->record(
                        action: 'system.ai_analysis_started',
                        auditable: $locked,
                        actor: null,
                        oldValues: ['status' => $initialStatus->value],
                        newValues: ['status' => SubmissionStatus::AiAnalysis->value],
                        metadata: self::SYSTEM_AUDIT_METADATA,
                    );

                    return true;
                }

                return $locked->status === SubmissionStatus::AiAnalysis;
            });

            if (! $shouldAnalyze) {
                $log->forceFill([
                    'status' => 'succeeded',
                    'latency_ms' => $this->elapsedMs($startedHr),
                    'finished_at' => now(),
                ])->save();

                return;
            }

            $submission = Submission::query()
                ->with([
                    'gameVersion.game',
                    'assets' => fn ($query) => $query->orderBy('sort_order')->orderBy('id'),
                    'contentDeclaration.details.indicator',
                ])
                ->find($submissionId);

            if (! $submission instanceof Submission || $submission->gameVersion?->game === null) {
                throw new NonRetryableAiException(
                    message: 'Submission or game relation missing for AI analysis.',
                    errorCode: 'SUBMISSION_RELATION_MISSING',
                );
            }

            $token = (string) config('services.ai.token', '');
            if ($token === '') {
                throw new NonRetryableAiException(
                    message: 'AI internal service token is not configured.',
                    errorCode: 'AI_TOKEN_NOT_CONFIGURED',
                );
            }

            $prepared = $this->prepareScreenshotInputs($submission->assets);
            $validAssetIds = array_map(
                static fn (array $item): int => (int) $item['asset_id'],
                $prepared['screenshots'],
            );

            $activeIndicators = ClassificationIndicator::query()
                ->with('defaultMinAgeCategory:id,code')
                ->where('is_active', true)
                ->orderBy('sort_order')
                ->get();

            $requestPayload = $this->buildAnalyzeRequestPayload($submission, $activeIndicators, $prepared);
            $baseUrl = rtrim((string) config('services.ai.base_url', 'http://127.0.0.1:8001'), '/');
            $timeout = max(1, (int) config('services.ai.timeout', 30));

            $response = Http::timeout($timeout)
                ->acceptJson()
                ->withHeaders(['X-Internal-Service-Token' => $token])
                ->post("{$baseUrl}/api/v1/analyze", $requestPayload);

            $httpStatus = $response->status();
            $log->http_status = $httpStatus;

            if (in_array($httpStatus, [401, 403, 413, 422], true)) {
                throw new NonRetryableAiException(
                    message: "AI service rejected request with HTTP {$httpStatus}.",
                    errorCode: "AI_HTTP_{$httpStatus}",
                    httpStatus: $httpStatus,
                );
            }

            if (! $response->successful()) {
                throw new RuntimeException("AI service returned transient HTTP {$httpStatus}.");
            }

            $decoded = $response->json();
            if (! is_array($decoded)) {
                throw new RuntimeException('AI service returned non-JSON payload.');
            }

            $ageCode = (string) ($decoded['recommended_age_category'] ?? '');
            $category = $this->resolveCategoryByCode($ageCode);
            if (! $category instanceof ClassificationCategory) {
                throw new RuntimeException("Unknown recommended_age_category [{$ageCode}] from AI service.");
            }

            $allowedCodes = $activeIndicators->pluck('code')->map(fn ($code): string => (string) $code)->all();
            $sanitizedFindings = $this->sanitizeFindings(
                is_array($decoded['findings'] ?? null) ? $decoded['findings'] : [],
                $allowedCodes,
                $validAssetIds,
            );

            $overallConfidence = $this->clampConfidence($decoded['overall_confidence'] ?? 0.0);
            $aiProvider = Str::limit((string) ($decoded['ai_provider'] ?? 'heuristic'), 50, '');
            $aiModelVersion = Str::limit((string) ($decoded['ai_model_version'] ?? 'igrs-heuristic-v1'), 100, '');
            $uncertaintyNotes = Str::limit((string) ($decoded['uncertainty_notes'] ?? ''), 5000, '...');
            $latencyMs = $this->elapsedMs($startedHr);

            $gameTitle = (string) $submission->gameVersion->game->title;

            DB::transaction(function () use (
                $submissionId,
                $category,
                $ageCode,
                $overallConfidence,
                $aiProvider,
                $aiModelVersion,
                $uncertaintyNotes,
                $sanitizedFindings,
                $latencyMs,
                $gameTitle,
            ): void {
                $locked = Submission::query()->whereKey($submissionId)->lockForUpdate()->first();
                if (! $locked instanceof Submission || $locked->status !== SubmissionStatus::AiAnalysis) {
                    return;
                }

                $result = AiResult::query()->where('submission_id', $locked->id)->first() ?? new AiResult;
                $result->forceFill([
                    'submission_id' => $locked->id,
                    'recommended_category_id' => $category->id,
                    'recommended_age_code' => $ageCode,
                    'status' => 'completed',
                    'overall_confidence' => $overallConfidence,
                    'ai_provider' => $aiProvider,
                    'ai_model_version' => $aiModelVersion,
                    'uncertainty_notes' => $uncertaintyNotes,
                    'requires_human_review' => true,
                    'findings' => $sanitizedFindings,
                    'raw_response_meta' => [
                        'latency_ms' => $latencyMs,
                        'finding_count' => count($sanitizedFindings),
                    ],
                    'analyzed_at' => now(),
                ])->save();

                $this->stateMachine->assertTransition($locked->status, SubmissionStatus::WaitingForReview);
                $locked->status = SubmissionStatus::WaitingForReview;
                $locked->save();

                $this->auditLogService->record(
                    action: 'system.ai_analysis_completed',
                    auditable: $locked,
                    actor: null,
                    oldValues: ['status' => SubmissionStatus::AiAnalysis->value],
                    newValues: [
                        'status' => SubmissionStatus::WaitingForReview->value,
                        'recommended_age_code' => $ageCode,
                        'overall_confidence' => $overallConfidence,
                        'ai_provider' => $aiProvider,
                        'ai_model_version' => $aiModelVersion,
                    ],
                    metadata: self::SYSTEM_AUDIT_METADATA,
                );

                $targetSubmissionId = (int) $locked->id;
                DB::afterCommit(function () use ($targetSubmissionId, $gameTitle, $ageCode): void {
                    $this->inAppNotificationService->notifySubmissionDeveloperOwner(
                        submissionId: $targetSubmissionId,
                        eventType: 'ai_analysis_completed',
                        title: "Pra-Analisis AI Selesai — {$gameTitle}",
                        body: "Hasil pra-rating internal AI ({$ageCode}) tersedia untuk ditinjau pada Tracker Pengajuan.",
                        actionUrl: "/developer/submissions/{$targetSubmissionId}",
                        metadata: ['submission_id' => $targetSubmissionId, 'recommended_age_code' => $ageCode],
                    );

                    $this->inAppNotificationService->notifyEligibleEvaluatorsForSubmission(
                        submissionId: $targetSubmissionId,
                        eventType: 'submission_ready_for_review',
                        title: "Pengajuan Baru Siap Evaluasi — {$gameTitle}",
                        body: "Pra-analisis AI selesai ({$ageCode}). Pengajuan menunggu verifikasi manual Evaluator.",
                        actionUrl: "/evaluator/reviews/{$targetSubmissionId}",
                        metadata: ['submission_id' => $targetSubmissionId, 'recommended_age_code' => $ageCode],
                    );
                });
            });

            $log->forceFill([
                'status' => 'succeeded',
                'provider' => $aiProvider,
                'model_version' => $aiModelVersion,
                'http_status' => $httpStatus,
                'latency_ms' => $latencyMs,
                'finished_at' => now(),
            ])->save();
        } catch (NonRetryableAiException $exception) {
            $log->forceFill([
                'status' => 'failed_fallback',
                'http_status' => $exception->httpStatus ?? $log->http_status,
                'latency_ms' => $this->elapsedMs($startedHr),
                'error_code' => Str::limit($exception->errorCode, 80, ''),
                'error_message' => $this->sanitizeErrorMessage($exception->getMessage()),
                'finished_at' => now(),
            ])->save();

            throw $exception;
        } catch (ConnectionException $exception) {
            $log->forceFill([
                'status' => 'retrying',
                'latency_ms' => $this->elapsedMs($startedHr),
                'error_code' => 'AI_CONNECTION_ERROR',
                'error_message' => $this->sanitizeErrorMessage($exception->getMessage()),
                'finished_at' => now(),
            ])->save();

            throw $exception;
        } catch (Throwable $exception) {
            $log->forceFill([
                'status' => 'retrying',
                'latency_ms' => $this->elapsedMs($startedHr),
                'error_code' => Str::limit(class_basename($exception), 80, ''),
                'error_message' => $this->sanitizeErrorMessage($exception->getMessage()),
                'finished_at' => now(),
            ])->save();

            throw $exception;
        }
    }

    public function markUnavailable(int $submissionId, string $jobUuid, Throwable $exception): void
    {
        $sanitizedMessage = $this->sanitizeErrorMessage($exception->getMessage());

        DB::transaction(function () use ($submissionId, $sanitizedMessage): void {
            $locked = Submission::query()->whereKey($submissionId)->lockForUpdate()->first();
            if (! $locked instanceof Submission) {
                return;
            }

            if ($locked->status === SubmissionStatus::Submitted) {
                $this->stateMachine->assertTransition($locked->status, SubmissionStatus::Validation);
                $locked->status = SubmissionStatus::Validation;
                $locked->save();
            }

            if (! in_array($locked->status, [SubmissionStatus::Validation, SubmissionStatus::AiAnalysis], true)) {
                return;
            }

            $previousStatus = $locked->status;
            $this->stateMachine->assertTransition($previousStatus, SubmissionStatus::AiUnavailable);
            $locked->status = SubmissionStatus::AiUnavailable;
            $locked->save();

            $result = AiResult::query()->where('submission_id', $locked->id)->first() ?? new AiResult;
            $result->forceFill([
                'submission_id' => $locked->id,
                'recommended_category_id' => null,
                'recommended_age_code' => null,
                'status' => 'unavailable',
                'overall_confidence' => null,
                'ai_provider' => 'fallback',
                'ai_model_version' => 'unavailable',
                'uncertainty_notes' => 'Layanan AI tidak tersedia setelah percobaan ulang otomatis; pengajuan diteruskan ke antrean Evaluator manual (RULE-04).',
                'requires_human_review' => true,
                'findings' => null,
                'raw_response_meta' => null,
                'analyzed_at' => null,
            ])->save();

            $this->auditLogService->record(
                action: 'system.ai_fallback_unavailable',
                auditable: $locked,
                actor: null,
                oldValues: ['status' => $previousStatus->value],
                newValues: [
                    'status' => SubmissionStatus::AiUnavailable->value,
                    'reason' => $sanitizedMessage,
                ],
                metadata: self::SYSTEM_AUDIT_METADATA,
            );

            $targetSubmissionId = (int) $locked->id;
            DB::afterCommit(function () use ($targetSubmissionId): void {
                $this->inAppNotificationService->notifySubmissionDeveloperOwner(
                    submissionId: $targetSubmissionId,
                    eventType: 'ai_analysis_unavailable',
                    title: 'Pra-Analisis AI Tidak Tersedia — Antrean Manual',
                    body: 'Layanan AI tidak merespons setelah percobaan ulang; pengajuan diteruskan langsung ke Evaluator.',
                    actionUrl: "/developer/submissions/{$targetSubmissionId}",
                    metadata: ['submission_id' => $targetSubmissionId],
                );

                $this->inAppNotificationService->notifyEligibleEvaluatorsForSubmission(
                    submissionId: $targetSubmissionId,
                    eventType: 'submission_ai_unavailable',
                    title: 'Antrean Manual Baru (AI Unavailable)',
                    body: 'Pengajuan membutuhkan evaluasi manual penuh karena layanan pra-analisis AI tidak tersedia.',
                    actionUrl: "/evaluator/reviews/{$targetSubmissionId}",
                    metadata: ['submission_id' => $targetSubmissionId],
                );
            });
        });

        $updated = AiJobLog::query()
            ->where('submission_id', $submissionId)
            ->when($jobUuid !== '', fn ($query) => $query->where('job_uuid', $jobUuid))
            ->whereIn('status', ['processing', 'retrying'])
            ->update([
                'status' => 'failed_fallback',
                'finished_at' => now(),
            ]);

        if ($updated === 0) {
            AiJobLog::query()
                ->where('submission_id', $submissionId)
                ->whereIn('status', ['processing', 'retrying'])
                ->orderByDesc('id')
                ->limit(1)
                ->update([
                    'status' => 'failed_fallback',
                    'finished_at' => now(),
                ]);
        }
    }

    public function triggerManualRetry(User $actor, Submission $submission): Submission
    {
        $cooldownSeconds = max(5, (int) config('services.ai.retry_cooldown_seconds', 60));
        $maxManualRetries = max(1, (int) config('services.ai.max_manual_retries', 3));

        return DB::transaction(function () use ($actor, $submission, $cooldownSeconds, $maxManualRetries): Submission {
            $locked = Submission::query()->whereKey($submission->id)->lockForUpdate()->firstOrFail();

            $this->stateMachine->assertTransition($locked->status, SubmissionStatus::AiAnalysis);

            $manualRetryCount = AuditLog::query()
                ->where('auditable_type', $locked->getMorphClass())
                ->where('auditable_id', $locked->id)
                ->where('action', 'submission.ai_retry_triggered')
                ->count();

            if ($manualRetryCount >= $maxManualRetries) {
                throw new HttpResponseException(response()->json([
                    'message' => 'Maximum manual AI retry attempts reached for this submission.',
                    'code' => 'AI_RETRY_LIMIT_REACHED',
                ], Response::HTTP_CONFLICT));
            }

            $latestLog = AiJobLog::query()
                ->where('submission_id', $locked->id)
                ->orderByDesc('id')
                ->first();

            if ($latestLog instanceof AiJobLog) {
                $referenceTime = $latestLog->finished_at ?? $latestLog->started_at ?? $latestLog->created_at;
                if ($referenceTime !== null && $referenceTime->gt(now()->subSeconds($cooldownSeconds))) {
                    throw new HttpResponseException(response()->json([
                        'message' => 'Please wait before triggering another AI analysis retry.',
                        'code' => 'AI_RETRY_COOLDOWN',
                    ], Response::HTTP_TOO_MANY_REQUESTS));
                }
            }

            $locked->status = SubmissionStatus::AiAnalysis;
            $locked->save();

            $this->auditLogService->record(
                action: 'submission.ai_retry_triggered',
                auditable: $locked,
                actor: $actor,
                oldValues: ['status' => SubmissionStatus::AiUnavailable->value],
                newValues: ['status' => SubmissionStatus::AiAnalysis->value],
            );

            return $locked->fresh();
        });
    }

    /**
     * @param  Collection<int, GameAsset>  $assets
     * @return array{screenshots: list<array{asset_id: int, filename: string, mime_type: string, image_base64: string}>, skipped_asset_types: list<string>}
     */
    public function prepareScreenshotInputs(Collection $assets): array
    {
        $maxScreenshots = max(1, (int) config('services.ai.max_screenshots', 6));
        $maxImageBytes = max(1, (int) config('services.ai.max_image_bytes', 2621440));
        $maxTotalBytes = max($maxImageBytes, (int) config('services.ai.max_total_image_bytes', 10485760));

        $screenshots = [];
        $skippedTypes = [];
        $totalBytes = 0;

        foreach ($assets as $asset) {
            if (! $asset instanceof GameAsset) {
                continue;
            }

            if (in_array($asset->asset_type, [AssetType::GameplayVideo, AssetType::StoryVideo, AssetType::Trailer], true)) {
                $skippedTypes[] = 'video';

                continue;
            }

            if ($asset->asset_type === AssetType::Audio) {
                $skippedTypes[] = 'audio';

                continue;
            }

            if ($asset->asset_type === AssetType::Document) {
                $skippedTypes[] = 'document';

                continue;
            }

            if ($asset->asset_type !== AssetType::Screenshot) {
                continue;
            }

            if (! in_array($asset->mime_type, ['image/jpeg', 'image/png', 'image/webp'], true)) {
                $skippedTypes[] = 'unsupported_screenshot_mime';

                continue;
            }

            if (count($screenshots) >= $maxScreenshots) {
                $skippedTypes[] = 'oversized_screenshot';

                continue;
            }

            try {
                $disk = $asset->storage_disk ?: 'private';
                $rawBytes = Storage::disk($disk)->get($asset->storage_key);
            } catch (Throwable) {
                $skippedTypes[] = 'unreadable_screenshot';

                continue;
            }

            if (! is_string($rawBytes) || $rawBytes === '') {
                $skippedTypes[] = 'unreadable_screenshot';

                continue;
            }

            $byteLength = strlen($rawBytes);
            if ($byteLength > $maxImageBytes || ($totalBytes + $byteLength) > $maxTotalBytes) {
                $skippedTypes[] = 'oversized_screenshot';

                continue;
            }

            $totalBytes += $byteLength;
            $screenshots[] = [
                'asset_id' => (int) $asset->id,
                'filename' => (string) $asset->original_filename,
                'mime_type' => (string) $asset->mime_type,
                'image_base64' => base64_encode($rawBytes),
            ];
        }

        return [
            'screenshots' => $screenshots,
            'skipped_asset_types' => array_values(array_unique($skippedTypes)),
        ];
    }

    /**
     * @param  array<int, mixed>  $rawFindings
     * @param  list<string>  $allowedIndicatorCodes
     * @param  list<int>  $validScreenshotIds
     * @return list<array{indicator_code: string, detected: bool, severity: string, confidence_score: float, evidence_asset_ids: list<int>, notes: string}>
     */
    public function sanitizeFindings(
        array $rawFindings,
        array $allowedIndicatorCodes,
        array $validScreenshotIds,
    ): array {
        $allowedSeverities = ['none', 'mild', 'moderate', 'strong'];
        $sanitizedByCode = [];

        foreach ($rawFindings as $item) {
            if (! is_array($item)) {
                continue;
            }

            $code = (string) ($item['indicator_code'] ?? '');
            if ($code === '' || ! in_array($code, $allowedIndicatorCodes, true) || array_key_exists($code, $sanitizedByCode)) {
                continue;
            }

            $severity = (string) ($item['severity'] ?? 'none');
            if (! in_array($severity, $allowedSeverities, true)) {
                $severity = 'none';
            }

            $rawEvidenceIds = is_array($item['evidence_asset_ids'] ?? null)
                ? array_map(static fn ($id): int => (int) $id, $item['evidence_asset_ids'])
                : [];
            $filteredEvidenceIds = array_values(array_unique(array_intersect($rawEvidenceIds, $validScreenshotIds)));

            $sanitizedByCode[$code] = [
                'indicator_code' => $code,
                'detected' => (bool) ($item['detected'] ?? false),
                'severity' => $severity,
                'confidence_score' => $this->clampConfidence($item['confidence_score'] ?? 0.0),
                'evidence_asset_ids' => $filteredEvidenceIds,
                'notes' => Str::limit((string) ($item['notes'] ?? ''), 1000, '...'),
            ];
        }

        return array_values($sanitizedByCode);
    }

    public function resolveCategoryByCode(string $code): ?ClassificationCategory
    {
        return ClassificationCategory::query()->where('code', $code)->first();
    }

    public function sanitizeErrorMessage(string $message): string
    {
        $token = (string) config('services.ai.token', '');
        $scrubbed = $message;

        if ($token !== '') {
            $scrubbed = str_replace($token, '[REDACTED]', $scrubbed);
        }

        $scrubbed = preg_replace('/(Bearer\s+)[A-Za-z0-9\-._~+\/=]+/i', '$1[REDACTED]', $scrubbed) ?? $scrubbed;
        $scrubbed = preg_replace('/(X-Internal-Service-Token:\s*)\S+/i', '$1[REDACTED]', $scrubbed) ?? $scrubbed;

        return Str::limit(trim($scrubbed), 1997, '...');
    }

    /**
     * @param  Collection<int, ClassificationIndicator>  $activeIndicators
     * @param  array{screenshots: list<array{asset_id: int, filename: string, mime_type: string, image_base64: string}>, skipped_asset_types: list<string>}  $prepared
     * @return array<string, mixed>
     */
    private function buildAnalyzeRequestPayload(
        Submission $submission,
        Collection $activeIndicators,
        array $prepared,
    ): array {
        $game = $submission->gameVersion->game;
        $declaration = $submission->contentDeclaration;

        $declarationsMap = [];
        $severitiesMap = [];

        if ($declaration !== null) {
            foreach ($declaration->details as $detail) {
                $code = $detail->indicator?->code;
                if ($code !== null) {
                    $declarationsMap[$code] = (bool) $detail->is_present;
                    $severitiesMap[$code] = $detail->severity instanceof ContentSeverity
                        ? $detail->severity->value
                        : (string) $detail->severity;
                }
            }
        }

        return [
            'submission_id' => $submission->id,
            'game_title' => $game->title,
            'description' => $game->description,
            'changelog' => $submission->gameVersion->changelog,
            'additional_notes' => $declaration?->additional_notes,
            'skipped_asset_types' => $prepared['skipped_asset_types'],
            'indicator_catalog' => $activeIndicators->map(fn (ClassificationIndicator $indicator): array => [
                'code' => $indicator->code,
                'name' => $indicator->name,
                'default_min_age_code' => $indicator->defaultMinAgeCategory?->code,
            ])->values()->all(),
            'content_declarations' => $declarationsMap,
            'declaration_severities' => $severitiesMap,
            'screenshots' => $prepared['screenshots'],
        ];
    }

    private function createProcessingLog(
        int $submissionId,
        string $jobUuid,
        int $attemptNumber,
        Carbon $startedAt,
    ): AiJobLog {
        $log = new AiJobLog;
        $log->forceFill([
            'submission_id' => $submissionId,
            'job_uuid' => Str::limit($jobUuid, 64, ''),
            'attempt_number' => max(1, $attemptNumber),
            'status' => 'processing',
            'provider' => null,
            'model_version' => null,
            'started_at' => $startedAt,
        ])->save();

        return $log;
    }

    private function clampConfidence(mixed $value): float
    {
        if (! is_numeric($value)) {
            return 0.0;
        }

        return round(min(1.0, max(0.0, (float) $value)), 3);
    }

    private function elapsedMs(int $startHr): int
    {
        return max(0, (int) round((hrtime(true) - $startHr) / 1_000_000));
    }
}
