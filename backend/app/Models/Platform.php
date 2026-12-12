<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

#[Fillable(['slug', 'name'])]
class Platform extends Model
{
    public function games(): BelongsToMany
    {
        return $this->belongsToMany(Game::class, 'game_platform');
    }
}
