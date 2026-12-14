<?php

namespace App\Http\Requests\Api\V1\Developer;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateDraftSubmissionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $normalized = [];

        foreach (['title', 'primary_language', 'version_number', 'description'] as $stringKey) {
            if ($this->has($stringKey) && is_string($this->input($stringKey))) {
                $normalized[$stringKey] = trim($this->input($stringKey));
            }
        }

        foreach (['publisher_name', 'changelog'] as $nullableKey) {
            if ($this->has($nullableKey) && is_string($this->input($nullableKey))) {
                $trimmed = trim($this->input($nullableKey));
                $normalized[$nullableKey] = $trimmed === '' ? null : $trimmed;
            }
        }

        if ($normalized !== []) {
            $this->merge($normalized);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'title' => ['sometimes', 'required', 'string', 'min:2', 'max:200'],
            'description' => ['sometimes', 'required', 'string', 'min:20', 'max:5000'],
            'publisher_name' => ['sometimes', 'nullable', 'string', 'max:150'],
            'game_mode' => ['sometimes', 'required', 'string', Rule::in(['single_player', 'multiplayer', 'both'])],
            'primary_language' => ['sometimes', 'required', 'string', 'max:50'],
            'genre_ids' => ['sometimes', 'required', 'array', 'min:1'],
            'genre_ids.*' => ['integer', 'distinct', 'exists:genres,id'],
            'platform_ids' => ['sometimes', 'required', 'array', 'min:1'],
            'platform_ids.*' => ['integer', 'distinct', 'exists:platforms,id'],
            'version_number' => ['sometimes', 'required', 'string', 'max:50', 'regex:/^v?\d+\.\d+(\.\d+)?$/i'],
            'changelog' => ['sometimes', 'nullable', 'string', 'max:3000'],
        ];
    }
}
