<?php

namespace App\Http\Resources\Api\V1;

use App\Models\AiJobLog;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin AiJobLog
 */
class AiJobLogSummaryResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $user = $request->user();
        $canViewDiagnostics = false;
        if ($user !== null && ! $request->routeIs('api.v1.developer.*')) {
            $user->loadMissing('roles');
            $canViewDiagnostics = $user->hasRole('admin') || $user->hasRole('evaluator');
        }

        return [
            'id' => $this->id,
            'attempt_number' => $this->attempt_number,
            'status' => $this->status,
            'provider' => $this->provider,
            'model_version' => $this->model_version,
            'latency_ms' => $this->latency_ms,
            'error_code' => $canViewDiagnostics ? $this->error_code : null,
            'error_message' => $canViewDiagnostics ? $this->error_message : null,
            'started_at' => $this->started_at?->toIso8601String(),
            'finished_at' => $this->finished_at?->toIso8601String(),
        ];
    }
}
