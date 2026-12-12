<?php

namespace App\Models;

use Database\Factories\ContentDeclarationFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'submission_id',
    'declared_by',
    'additional_notes',
    'confirmed_accurate',
    'declared_at',
])]
class ContentDeclaration extends Model
{
    /** @use HasFactory<ContentDeclarationFactory> */
    use HasFactory;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'confirmed_accurate' => 'boolean',
            'declared_at' => 'datetime',
        ];
    }

    public function submission(): BelongsTo
    {
        return $this->belongsTo(Submission::class);
    }

    public function declarant(): BelongsTo
    {
        return $this->belongsTo(User::class, 'declared_by');
    }

    public function details(): HasMany
    {
        return $this->hasMany(DeclarationDetail::class);
    }
}
