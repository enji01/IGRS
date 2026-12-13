<?php

namespace App\Models;

use App\Enums\DeveloperVerificationStatus;
use Database\Factories\DeveloperProfileFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Developer studio verification profile.
 *
 * Note: `verified_by` records the last reviewing Administrator on both `verified` and `rejected` decisions.
 *
 * @use HasFactory<DeveloperProfileFactory>
 */
#[Fillable([
    'studio_name',
    'country',
    'website_url',
    'contact_email',
    'contact_phone',
    'supporting_document_note',
])]
class DeveloperProfile extends Model
{
    /** @use HasFactory<DeveloperProfileFactory> */
    use HasFactory, SoftDeletes;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'verification_status' => DeveloperVerificationStatus::class,
            'verified_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function verifier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'verified_by');
    }

    public function games(): HasMany
    {
        return $this->hasMany(Game::class);
    }
}
