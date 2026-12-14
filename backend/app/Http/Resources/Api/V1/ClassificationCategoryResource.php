<?php

namespace App\Http\Resources\Api\V1;

use App\Models\ClassificationCategory;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin ClassificationCategory
 */
class ClassificationCategoryResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'name' => $this->name,
            'min_age' => $this->min_age,
            'description' => $this->description,
            'sort_order' => $this->sort_order,
        ];
    }
}
