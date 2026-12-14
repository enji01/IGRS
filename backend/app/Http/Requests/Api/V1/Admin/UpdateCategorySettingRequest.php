<?php

namespace App\Http\Requests\Api\V1\Admin;

use Illuminate\Foundation\Http\FormRequest;

class UpdateCategorySettingRequest extends FormRequest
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
            'min_age' => ['prohibited'],
            'sort_order' => ['prohibited'],
            'is_active' => ['prohibited'],
            'name' => ['sometimes', 'required', 'string', 'min:3', 'max:100'],
            'description' => ['sometimes', 'required', 'string', 'min:10', 'max:1000'],
        ];
    }
}
