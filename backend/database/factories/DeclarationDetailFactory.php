<?php

namespace Database\Factories;

use App\Enums\ContentSeverity;
use App\Models\ClassificationIndicator;
use App\Models\ContentDeclaration;
use App\Models\DeclarationDetail;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<DeclarationDetail>
 */
class DeclarationDetailFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'content_declaration_id' => ContentDeclaration::factory(),
            'indicator_id' => ClassificationIndicator::query()->value('id') ?? 1,
            'is_present' => false,
            'severity' => ContentSeverity::None,
            'developer_notes' => null,
        ];
    }
}
