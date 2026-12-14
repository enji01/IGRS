<?php

namespace App\Http\Requests\Api\V1\Developer;

use App\Enums\GameReleaseStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateGameReleaseStatusRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('release_status') && is_string($this->input('release_status'))) {
            $this->merge([
                'release_status' => strtolower(trim($this->input('release_status'))),
            ]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'release_status' => ['required', 'string', Rule::enum(GameReleaseStatus::class)],
            'release_date' => ['sometimes', 'nullable', 'date'],
        ];
    }
}
