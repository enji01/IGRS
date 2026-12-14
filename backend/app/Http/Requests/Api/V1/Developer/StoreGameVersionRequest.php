<?php

namespace App\Http\Requests\Api\V1\Developer;

use App\Enums\VersionUpdateType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreGameVersionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $normalized = [];

        foreach (['version_number', 'changelog', 'update_type'] as $key) {
            if ($this->has($key) && is_string($this->input($key))) {
                $normalized[$key] = trim($this->input($key));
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
            'version_number' => ['required', 'string', 'max:50', 'regex:/^v?\d+\.\d+(\.\d+)?$/i'],
            'update_type' => [
                'required',
                'string',
                Rule::in([
                    VersionUpdateType::MinorPatch->value,
                    VersionUpdateType::ContentUpdate->value,
                ]),
            ],
            'changelog' => ['required', 'string', 'min:10', 'max:3000'],
            'clone_latest_assets' => ['sometimes', 'boolean'],
        ];
    }
}
