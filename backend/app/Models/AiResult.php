<?php

namespace App\Models;

use Database\Factories\AiResultFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([])]
class AiResult extends Model
{
    /** @use HasFactory<AiResultFactory> */
    use HasFactory;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'overall_confidence' => 'float',
            'requires_human_review' => 'boolean',
            'findings' => 'array',
            'raw_response_meta' => 'array',
            'analyzed_at' => 'datetime',
        ];
    }

    public function submission(): BelongsTo
    {
        return $this->belongsTo(Submission::class);
    }

    public function recommendedCategory(): BelongsTo
    {
        return $this->belongsTo(ClassificationCategory::class, 'recommended_category_id');
    }
}
