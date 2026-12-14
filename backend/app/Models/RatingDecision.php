<?php

namespace App\Models;

use Database\Factories\RatingDecisionFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use LogicException;

#[Fillable([])]
class RatingDecision extends Model
{
    /** @use HasFactory<RatingDecisionFactory> */
    use HasFactory;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'ai_agreed' => 'boolean',
            'decided_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::updating(function (): never {
            throw new LogicException('RatingDecision records are append-only and cannot be updated.');
        });

        static::deleting(function (): never {
            throw new LogicException('RatingDecision records are append-only and cannot be deleted.');
        });
    }

    public function submission(): BelongsTo
    {
        return $this->belongsTo(Submission::class);
    }

    public function evaluation(): BelongsTo
    {
        return $this->belongsTo(Evaluation::class);
    }

    public function decider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'decided_by');
    }

    public function ageCategory(): BelongsTo
    {
        return $this->belongsTo(ClassificationCategory::class, 'age_category_id');
    }
}
