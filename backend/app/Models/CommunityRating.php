<?php

namespace App\Models;

use Database\Factories\CommunityRatingFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable([
    'gameplay_rating',
    'visuals_rating',
    'audio_rating',
    'story_rating',
    'value_rating',
    'overall_rating',
    'review_title',
    'review_body',
])]
class CommunityRating extends Model
{
    /** @use HasFactory<CommunityRatingFactory> */
    use HasFactory, SoftDeletes;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'gameplay_rating' => 'integer',
            'visuals_rating' => 'integer',
            'audio_rating' => 'integer',
            'story_rating' => 'integer',
            'value_rating' => 'integer',
            'overall_rating' => 'float',
        ];
    }

    public function game(): BelongsTo
    {
        return $this->belongsTo(Game::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
