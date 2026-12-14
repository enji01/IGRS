<?php

namespace App\Models;

use App\Enums\ContentSeverity;
use Database\Factories\EvaluationDetailFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'indicator_id',
    'is_present',
    'severity',
    'evaluator_notes',
])]
class EvaluationDetail extends Model
{
    /** @use HasFactory<EvaluationDetailFactory> */
    use HasFactory;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'is_present' => 'boolean',
            'severity' => ContentSeverity::class,
        ];
    }

    public function evaluation(): BelongsTo
    {
        return $this->belongsTo(Evaluation::class);
    }

    public function indicator(): BelongsTo
    {
        return $this->belongsTo(ClassificationIndicator::class, 'indicator_id');
    }
}
