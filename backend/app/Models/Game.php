<?php

namespace App\Models;

use App\Enums\GameReleaseStatus;
use Database\Factories\GameFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable([
    'title',
    'slug',
    'description',
    'publisher_name',
    'game_mode',
    'primary_language',
    'release_status',
    'release_date',
])]
class Game extends Model
{
    /** @use HasFactory<GameFactory> */
    use HasFactory, SoftDeletes;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'release_status' => GameReleaseStatus::class,
            'release_date' => 'date',
        ];
    }

    public function developerProfile(): BelongsTo
    {
        return $this->belongsTo(DeveloperProfile::class);
    }

    public function officialAgeCategory(): BelongsTo
    {
        return $this->belongsTo(ClassificationCategory::class, 'official_age_category_id');
    }

    public function genres(): BelongsToMany
    {
        return $this->belongsToMany(Genre::class, 'game_genre');
    }

    public function platforms(): BelongsToMany
    {
        return $this->belongsToMany(Platform::class, 'game_platform');
    }

    public function versions(): HasMany
    {
        return $this->hasMany(GameVersion::class);
    }

    public function communityRatings(): HasMany
    {
        return $this->hasMany(CommunityRating::class);
    }

    public function contentFeedbacks(): HasMany
    {
        return $this->hasMany(ContentFeedback::class);
    }

    public function communityReports(): HasMany
    {
        return $this->hasMany(CommunityReport::class);
    }
}
