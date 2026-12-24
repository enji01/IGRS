<?php

namespace App\Http\Requests\Api\V1\Community;

use App\Enums\CommunityReportReason;
use App\Enums\CommunityReportTargetType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreCommunityReportRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $desc = $this->input('description');
        if (is_string($desc)) {
            $trimmed = trim($desc);
            $this->merge(['description' => $trimmed === '' ? null : $trimmed]);
        }
    }

    /**
     * Intentionally omits Rule::exists on target_id so RULE-03 anti-oracle 404 runs before target probing.
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'target_type' => ['required', 'string', Rule::enum(CommunityReportTargetType::class)],
            'target_id' => ['nullable', 'integer', 'min:1'],
            'reason_category' => ['required', 'string', Rule::enum(CommunityReportReason::class)],
            'description' => ['required', 'string', 'min:10', 'max:2000'],
        ];
    }
}
