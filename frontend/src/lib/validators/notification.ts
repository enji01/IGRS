import { parseSafeInternalPath } from "@/lib/redirect";
import type { DeveloperProfile } from "@/lib/validators/developer";
import type {
  AiResultItem,
  RatingDecisionItem,
} from "@/lib/validators/evaluator";
import type {
  DeveloperGameSummary,
  SubmissionDetail,
} from "@/lib/validators/submission";

export interface InAppNotificationItem {
  id: number;
  event_type: string;
  title: string;
  body: string;
  action_url: string | null;
  metadata: Record<string, unknown> | unknown[] | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string | null;
}

export interface NotificationsPaginationMeta {
  current_page?: number;
  last_page?: number;
  per_page?: number;
  total?: number;
  unread_count: number;
}

export interface NotificationsResponse {
  data: InAppNotificationItem[];
  meta: NotificationsPaginationMeta;
}

export interface DeveloperDashboardCounts {
  total_games: number;
  draft_count: number;
  in_review_count: number;
  revision_required_count: number;
  approved_count: number;
  rejected_count: number;
  released_count: number;
}

export interface DeveloperDashboardData {
  studio_profile: DeveloperProfile | null;
  profile_archived: boolean;
  counts: DeveloperDashboardCounts;
  recent_submissions: DeveloperGameSummary[];
  unread_notifications_count: number;
}

export interface AiJobLogSummaryItem {
  id: number;
  attempt_number: number;
  status: string;
  provider: string | null;
  model_version: string | null;
  latency_ms: number | null;
  error_code: string | null;
  error_message: string | null;
  started_at: string | null;
  finished_at: string | null;
}

export interface AuditTimelineItem {
  id: number;
  action: string;
  label: string;
  actor_type: string;
  created_at: string | null;
}

export interface SubmissionTrackerData {
  submission: SubmissionDetail;
  ai_result: AiResultItem | null;
  latest_ai_job: AiJobLogSummaryItem | null;
  decision_history: RatingDecisionItem[];
  audit_timeline: AuditTimelineItem[];
}

export function sanitizeNotificationActionUrl(
  candidate: string | null | undefined,
): string | null {
  return parseSafeInternalPath(candidate);
}

export function getNotificationEventMeta(eventType: string): {
  label: string;
  badgeClass: string;
} {
  switch (eventType) {
    case "ai_analysis_completed":
      return {
        label: "Pra-Analisis AI",
        badgeClass: "border-state-info/30 bg-state-info-bg text-state-info",
      };
    case "ai_analysis_unavailable":
      return {
        label: "AI Fallback Manual",
        badgeClass:
          "border-state-warning/30 bg-state-warning-bg text-state-warning",
      };
    case "submission_ready_for_review":
    case "minor_patch_ready_for_review":
      return {
        label: "Antrean Evaluator",
        badgeClass: "border-brand-primary/30 bg-subtle text-brand-primary",
      };
    case "decision_approved":
    case "developer_profile_verified":
      return {
        label: "Disetujui",
        badgeClass:
          "border-state-success/30 bg-state-success-bg text-state-success",
      };
    case "decision_revision_required":
      return {
        label: "Perlu Revisi",
        badgeClass:
          "border-state-warning/30 bg-state-warning-bg text-state-warning",
      };
    case "decision_rejected":
    case "developer_profile_rejected":
      return {
        label: "Ditolak",
        badgeClass:
          "border-state-danger/30 bg-state-danger-bg text-state-danger",
      };
    case "developer_profile_registered":
      return {
        label: "Verifikasi Studio",
        badgeClass: "border-border-default bg-subtle text-ink-secondary",
      };
    case "content_feedback_submitted":
      return {
        label: "Masukan Konten Baru",
        badgeClass:
          "border-state-info/30 bg-state-info-bg text-state-info",
      };
    case "content_feedback_updated":
      return {
        label: "Tindak Lanjut Masukan",
        badgeClass:
          "border-state-success/30 bg-state-success-bg text-state-success",
      };
    case "community_report_submitted":
      return {
        label: "Laporan Komunitas",
        badgeClass:
          "border-state-warning/30 bg-state-warning-bg text-state-warning",
      };
    case "community_report_resolved":
      return {
        label: "Moderasi Laporan",
        badgeClass:
          "border-state-success/30 bg-state-success-bg text-state-success",
      };
    case "community_rating_moderated":
      return {
        label: "Moderasi Ulasan",
        badgeClass:
          "border-state-danger/30 bg-state-danger-bg text-state-danger",
      };
    default:
      return {
        label: "Notifikasi Sistem",
        badgeClass: "border-border-default bg-subtle text-ink-secondary",
      };
  }
}
