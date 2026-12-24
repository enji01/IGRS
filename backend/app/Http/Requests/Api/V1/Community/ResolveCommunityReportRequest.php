<?php

namespace App\Http\Requests\Api\V1\Community;

use App\Enums\CommunityReportStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ResolveCommunityReportRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        foreach (['status', 'action_taken'] as $field) {
            if (is_string($this->input($field))) {
                $trimmed = strtolower(trim((string) $this->input($field)));
                $this->merge([$field => $trimmed === '' ? null : $trimmed]);
            }
        }
        if (is_string($this->input('resolution_notes'))) {
            $trimmed = trim((string) $this->input('resolution_notes'));
            $this->merge(['resolution_notes' => $trimmed === '' ? null : $trimmed]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $requiresNotes = in_array($this->input('status'), [
            CommunityReportStatus::Resolved->value,
            CommunityReportStatus::Dismissed->value,
        ], true);

        return [
            'status' => [
                'required',
                'string',
                Rule::in([
                    CommunityReportStatus::InReview->value,
                    CommunityReportStatus::Resolved->value,
                    CommunityReportStatus::Dismissed->value,
                ]),
            ],
            'resolution_notes' => [
                $requiresNotes ? 'required' : 'nullable',
                'string',
                $requiresNotes ? 'min:5' : 'min:3',
                'max:2000',
            ],
            'remove_reported_review' => ['nullable', 'boolean'],
            'action_taken' => ['nullable', 'string', Rule::in(['none', 'warning_issued', 'review_removed'])],
        ];
    }
}
