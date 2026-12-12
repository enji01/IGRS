<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['code', 'name', 'min_age', 'description', 'sort_order', 'is_active'])]
class ClassificationCategory extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'min_age' => 'integer',
            'sort_order' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    public function indicators(): HasMany
    {
        return $this->hasMany(ClassificationIndicator::class, 'default_min_age_category_id');
    }

    public function games(): HasMany
    {
        return $this->hasMany(Game::class, 'official_age_category_id');
    }
}
