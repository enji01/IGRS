<?php

namespace App\Http\Resources\Api\V1;

use App\Models\ClassificationCategory;
use App\Models\ClassificationIndicator;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin ClassificationIndicator
 */
class ClassificationIndicatorResource extends JsonResource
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
            'description' => $this->description,
            'sort_order' => $this->sort_order,
            'is_active' => (bool) $this->is_active,
            'default_min_age_category' => $this->whenLoaded('defaultMinAgeCategory', function (): ?array {
                $category = $this->defaultMinAgeCategory;
                if (! $category instanceof ClassificationCategory) {
                    return null;
                }

                return [
                    'id' => $category->id,
                    'code' => $category->code,
                    'name' => $category->name,
                    'min_age' => $category->min_age,
                ];
            }),
        ];
    }
}
