<?php

namespace App\Models;

use App\Enums\ContentFeedbackStatus;
use App\Enums\ContentFeedbackType;
use App\Enums\ContentSeverity;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable([])]
class ContentFeedback extends Model
{
    use SoftDeletes;

    protected $table = 'content_feedbacks';

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'feedback_type' => ContentFeedbackType::class,
            'suggested_severity' => ContentSeverity::class,
            'status' => ContentFeedbackStatus::class,
            'reviewed_at' => 'datetime',
        ];
    }

    public function game(): BelongsTo
    {
        return $this->belongsTo(Game::class);
    }

    public function gameVersion(): BelongsTo
    {
        return $this->belongsTo(GameVersion::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function indicator(): BelongsTo
    {
        return $this->belongsTo(ClassificationIndicator::class, 'indicator_id');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }
}
