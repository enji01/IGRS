<?php

namespace App\Http\Resources\Api\V1;

use App\Enums\AuditActorType;
use App\Models\AuditLog;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin AuditLog
 */
class AuditTimelineItemResource extends JsonResource
{
    /**
     * Strict allowlist mapping so internal old_values, new_values, emails, and IPs never serialize.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $label = match ($this->action) {
            'developer.draft_created', 'developer.game_created' => 'Draf pengajuan perdana dibuat',
            'developer.version_created' => 'Draf versi baru dibuat',
            'developer.revision_created' => 'Draf revisi dibuat',
            'developer.draft_updated', 'developer.submission_updated' => 'Metadata pengajuan diperbarui',
            'developer.draft_deleted' => 'Draf pengajuan dihapus',
            'developer.submission_submitted' => 'Pengajuan dikirim untuk verifikasi IGRS',
            'developer.asset_uploaded' => 'Aset media privat diunggah',
            'developer.asset_deleted' => 'Aset media privat dihapus',
            'developer.declaration_saved' => 'Deklarasi konten pengembang disimpan',
            'system.minor_patch_fast_tracked' => 'Minor Patch diteruskan ke verifikasi ringan',
            'system.ai_analysis_started', 'ai.analysis_started' => 'Pra-analisis AI dimulai',
            'system.ai_analysis_completed', 'ai.analysis_completed' => 'Pra-analisis AI selesai diproses',
            'system.ai_fallback_unavailable', 'ai.analysis_unavailable' => 'Pra-analisis AI tidak tersedia (diteruskan ke antrean manual)',
            'submission.ai_retry_triggered', 'ai.analysis_retried' => 'Pra-analisis AI dijadwalkan ulang',
            'evaluator.evaluation_started', 'evaluator.review_started' => 'Evaluasi manual dimulai oleh Evaluator',
            'evaluator.assessment_saved' => 'Penilaian indikator Evaluator disimpan',
            'evaluator.decision_submitted',
            'evaluator.decision_approved',
            'evaluator.decision_revision_required',
            'evaluator.decision_rejected' => 'Keputusan klasifikasi Evaluator diterbitkan',
            default => 'Aktivitas pengajuan tercatat',
        };

        return [
            'id' => $this->id,
            'action' => $this->action,
            'label' => $label,
            'actor_type' => $this->actor_type instanceof AuditActorType
                ? $this->actor_type->value
                : $this->actor_type,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
