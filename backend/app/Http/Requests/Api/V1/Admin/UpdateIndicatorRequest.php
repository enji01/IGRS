<?php

namespace App\Http\Requests\Api\V1\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateIndicatorRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $merged = [];
        foreach (['name', 'description'] as $field) {
            if ($this->has($field) && is_string($this->input($field))) {
                $merged[$field] = trim((string) $this->input($field));
            }
        }
        if ($merged !== []) {
            $this->merge($merged);
        }
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'code' => ['prohibited'],
            'name' => ['sometimes', 'required', 'string', 'min:3', 'max:150'],
            'description' => ['sometimes', 'required', 'string', 'min:10', 'max:1000'],
            'default_min_age_category_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('classification_categories', 'id')->where('is_active', true),
            ],
            'sort_order' => ['sometimes', 'required', 'integer', 'min:1', 'max:65535'],
            'is_active' => ['sometimes', 'required', 'boolean'],
        ];
    }
}
