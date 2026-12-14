<?php

namespace App\Http\Resources\Api\V1;

use App\Models\Submission;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Submission
 */
class EvaluatorQueueItemResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $version = $this->relationLoaded('gameVersion') ? $this->gameVersion : null;
        $game = $version !== null && $version->relationLoaded('game') ? $version->game : null;
        $studio = $game !== null && $game->relationLoaded('developerProfile') ? $game->developerProfile : null;
        $officialCategory = $game !== null && $game->relationLoaded('officialAgeCategory') ? $game->officialAgeCategory : null;
        $aiResult = $this->relationLoaded('aiResult') ? $this->aiResult : null;
        $evaluation = $this->relationLoaded('evaluation') ? $this->evaluation : null;
        $evaluator = $evaluation !== null && $evaluation->relationLoaded('evaluator') ? $evaluation->evaluator : null;

        return [
            'submission_id' => $this->id,
            'status' => $this->status->value,
            'attempt_number' => $this->attempt_number,
            'submitted_at' => $this->submitted_at?->toIso8601String(),
            'game' => $game !== null ? [
                'id' => $game->id,
                'title' => $game->title,
                'slug' => $game->slug,
                'game_mode' => $game->game_mode,
                'official_age_category' => $officialCategory !== null
                    ? new ClassificationCategoryResource($officialCategory)
                    : null,
            ] : null,
            'version' => $version !== null ? [
                'id' => $version->id,
                'version_number' => $version->version_number,
                'update_type' => $version->update_type->value,
            ] : null,
            'studio' => $studio !== null ? new EvaluatorStudioSummaryResource($studio) : null,
            'ai_status' => $aiResult?->status,
            'ai_recommended_age_code' => $aiResult?->recommended_age_code,
            'ai_confidence' => $aiResult?->overall_confidence,
            'assigned_evaluator' => $evaluator !== null ? [
                'id' => $evaluator->id,
                'full_name' => $evaluator->full_name,
                'username' => $evaluator->username,
            ] : null,
            'started_at' => $evaluation?->started_at?->toIso8601String(),
        ];
    }
}
