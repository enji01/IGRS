<?php

namespace App\Models;

use App\Enums\SubmissionStatus;
use Database\Factories\SubmissionFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable([])]
class Submission extends Model
{
    /** @use HasFactory<SubmissionFactory> */
    use HasFactory, SoftDeletes;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'attempt_number' => 'integer',
            'status' => SubmissionStatus::class,
            'submitted_at' => 'datetime',
        ];
    }

    public function gameVersion(): BelongsTo
    {
        return $this->belongsTo(GameVersion::class);
    }

    public function parentSubmission(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_submission_id');
    }

    public function revisions(): HasMany
    {
        return $this->hasMany(self::class, 'parent_submission_id');
    }

    public function submitter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submitted_by');
    }

    public function assets(): HasMany
    {
        return $this->hasMany(GameAsset::class);
    }

    public function contentDeclaration(): HasOne
    {
        return $this->hasOne(ContentDeclaration::class);
    }

    public function aiResult(): HasOne
    {
        return $this->hasOne(AiResult::class);
    }

    public function aiJobLogs(): HasMany
    {
        return $this->hasMany(AiJobLog::class);
    }

    public function evaluation(): HasOne
    {
        return $this->hasOne(Evaluation::class);
    }

    public function ratingDecisions(): HasMany
    {
        return $this->hasMany(RatingDecision::class);
    }
}
