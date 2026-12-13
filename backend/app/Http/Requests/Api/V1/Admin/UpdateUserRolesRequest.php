<?php

namespace App\Http\Requests\Api\V1\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;

class UpdateUserRolesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $rawSlugs = $this->input('role_slugs');

        if (! is_array($rawSlugs)) {
            return;
        }

        $normalized = [];

        foreach ($rawSlugs as $slug) {
            if (! is_string($slug)) {
                $normalized[] = $slug;

                continue;
            }

            $clean = Str::lower(trim($slug));

            if ($clean !== '') {
                $normalized[] = $clean;
            }
        }

        $this->merge([
            'role_slugs' => array_values(array_unique($normalized, SORT_REGULAR)),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'role_slugs' => ['required', 'array', 'min:1'],
            'role_slugs.*' => ['required', 'string', 'distinct', 'exists:roles,slug'],
        ];
    }
}
