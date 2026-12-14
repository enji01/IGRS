<?php

namespace App\Models;

use App\Enums\ContentSeverity;
use Database\Factories\DeclarationDetailFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'content_declaration_id',
    'indicator_id',
    'is_present',
    'severity',
    'developer_notes',
])]
class DeclarationDetail extends Model
{
    /** @use HasFactory<DeclarationDetailFactory> */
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

    public function contentDeclaration(): BelongsTo
    {
        return $this->belongsTo(ContentDeclaration::class);
    }

    public function indicator(): BelongsTo
    {
        return $this->belongsTo(ClassificationIndicator::class, 'indicator_id');
    }
}
