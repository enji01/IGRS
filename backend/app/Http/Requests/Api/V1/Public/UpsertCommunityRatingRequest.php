<?php

namespace App\Http\Requests\Api\V1\Public;

use Illuminate\Foundation\Http\FormRequest;

class UpsertCommunityRatingRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $updates = [];

        foreach (['review_title', 'review_body'] as $field) {
            if ($this->has($field) && is_string($this->input($field))) {
                $trimmed = trim((string) $this->input($field));
                $updates[$field] = $trimmed === '' ? null : $trimmed;
            }
        }

        if ($updates !== []) {
            $this->merge($updates);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'gameplay_rating' => ['required', 'integer', 'min:1', 'max:5'],
            'visuals_rating' => ['required', 'integer', 'min:1', 'max:5'],
            'audio_rating' => ['required', 'integer', 'min:1', 'max:5'],
            'story_rating' => ['required', 'integer', 'min:1', 'max:5'],
            'value_rating' => ['required', 'integer', 'min:1', 'max:5'],
            'review_title' => ['nullable', 'string', 'min:3', 'max:150'],
            'review_body' => ['nullable', 'string', 'min:10', 'max:2000', 'required_with:review_title'],
        ];
    }
}
