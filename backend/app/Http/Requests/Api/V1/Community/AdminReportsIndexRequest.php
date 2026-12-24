<?php

namespace App\Http\Requests\Api\V1\Community;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class AdminReportsIndexRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        foreach (['status', 'target_type'] as $field) {
            if (is_string($this->input($field))) {
                $this->merge([$field => strtolower(trim((string) $this->input($field)))]);
            }
        }
        if (is_string($this->input('search'))) {
            $trimmed = trim((string) $this->input('search'));
            $this->merge(['search' => $trimmed === '' ? null : $trimmed]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'status' => ['nullable', 'string', Rule::in(['open', 'in_review', 'resolved', 'dismissed', 'all'])],
            'target_type' => ['nullable', 'string', Rule::in(['game', 'community_rating', 'all'])],
            'search' => ['nullable', 'string', 'max:100'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:30'],
            'page' => ['nullable', 'integer', 'min:1'],
        ];
    }
}
