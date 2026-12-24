<?php

namespace App\Models;

use App\Enums\CommunityReportReason;
use App\Enums\CommunityReportStatus;
use App\Enums\CommunityReportTargetType;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable([])]
class CommunityReport extends Model
{
    use SoftDeletes;

    protected $table = 'community_reports';

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'target_type' => CommunityReportTargetType::class,
            'reason_category' => CommunityReportReason::class,
            'status' => CommunityReportStatus::class,
            'resolved_at' => 'datetime',
        ];
    }

    public function game(): BelongsTo
    {
        return $this->belongsTo(Game::class);
    }

    public function reporter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reporter_id');
    }

    public function resolver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'resolved_by');
    }

    public function reportedRating(): BelongsTo
    {
        return $this->belongsTo(CommunityRating::class, 'reported_rating_id');
    }
}
