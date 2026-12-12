<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['code', 'name', 'description', 'default_min_age_category_id', 'sort_order', 'is_active'])]
class ClassificationIndicator extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'sort_order' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    public function defaultMinAgeCategory(): BelongsTo
    {
        return $this->belongsTo(ClassificationCategory::class, 'default_min_age_category_id');
    }

    public function declarationDetails(): HasMany
    {
        return $this->hasMany(DeclarationDetail::class, 'indicator_id');
    }
}
