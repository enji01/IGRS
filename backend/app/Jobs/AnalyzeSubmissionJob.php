<?php

namespace App\Jobs;

use App\Exceptions\NonRetryableAiException;
use App\Services\AiPreRatingService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Str;
use Throwable;

class AnalyzeSubmissionJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    /**
     * @var list<int>
     */
    public array $backoff = [10, 30, 60];

    private ?string $executionUuid = null;

    public function __construct(public readonly int $submissionId) {}

    public function handle(AiPreRatingService $service): void
    {
        $jobUuid = $this->resolveJobUuid();
        $attemptNumber = $this->job !== null ? max(1, $this->attempts()) : 1;

        try {
            $service->processSubmission($this->submissionId, $jobUuid, $attemptNumber);
        } catch (NonRetryableAiException $exception) {
            if ($this->job !== null) {
                $this->fail($exception);

                return;
            }

            $this->failed($exception);
        }
    }

    public function failed(?Throwable $exception): void
    {
        $service = app(AiPreRatingService::class);
        $error = $exception ?? new \RuntimeException('AI pre-rating job failed without exception payload.');
        $service->markUnavailable($this->submissionId, $this->resolveJobUuid(), $error);
    }

    private function resolveJobUuid(): string
    {
        if ($this->executionUuid !== null) {
            return $this->executionUuid;
        }

        $queueUuid = $this->job !== null && method_exists($this->job, 'uuid')
            ? $this->job->uuid()
            : null;

        $this->executionUuid = is_string($queueUuid) && $queueUuid !== ''
            ? $queueUuid
            : Str::uuid()->toString();

        return $this->executionUuid;
    }
}
