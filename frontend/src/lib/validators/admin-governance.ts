import { z } from "zod";
import type { AuthRole as RoleItem } from "@/lib/validators/auth";
import type {
  DeveloperProfile,
  AdminDeveloperQueueMeta,
} from "@/lib/validators/developer";

export interface AdminUserCounts {
  total: number;
  active: number;
  suspended: number;
  archived: number;
}

export interface AdminDeveloperCounts {
  pending: number;
  verified: number;
  rejected: number;
}

export interface AdminSubmissionCounts {
  total_games: number;
  released_games: number;
  in_review: number;
  revision_required: number;
  approved: number;
  rejected: number;
}

export interface AdminSettingsCounts {
  categories_count: number;
  active_indicators_count: number;
  total_indicators_count: number;
}

export interface AdminAuditLogActor {
  id: number;
  full_name: string;
  username: string;
}

export interface AdminAuditLogItem {
  id: number;
  actor_id: number | null;
  actor_type: string;
  actor_email: string | null;
  actor_role: string | null;
  actor: AdminAuditLogActor | null;
  action: string;
  auditable_type: string;
  auditable_id: number;
  old_values: Record<string, unknown> | unknown[] | null;
  new_values: Record<string, unknown> | unknown[] | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string | null;
}

export interface AdminAuditLogsResponse {
  data: AdminAuditLogItem[];
  links?: {
    first: string | null;
    last: string | null;
    prev: string | null;
    next: string | null;
  };
  meta: AdminDeveloperQueueMeta | {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

export interface AdminDashboardData {
  user_counts: AdminUserCounts;
  developer_counts: AdminDeveloperCounts;
  submission_counts: AdminSubmissionCounts;
  settings_counts: AdminSettingsCounts;
  recent_audit_logs: AdminAuditLogItem[];
  unread_notifications_count: number;
}

export interface ClassificationSettingCategory {
  id: number;
  code: string;
  name: string;
  min_age: number;
  description: string;
  sort_order: number;
}

export interface ClassificationSettingIndicator {
  id: number;
  code: string;
  name: string;
  description: string;
  sort_order: number;
  is_active: boolean;
  default_min_age_category?: {
    id: number;
    code: string;
    name: string;
    min_age: number;
  } | null;
}

export interface AdminSettingsData {
  categories: ClassificationSettingCategory[];
  indicators: ClassificationSettingIndicator[];
}

export interface AdminUserItem {
  id: number;
  full_name: string;
  username: string;
  email: string;
  profile_picture: string | null;
  account_status: "active" | "suspended";
  email_verified_at: string | null;
  roles: RoleItem[];
  developer_profile?: Pick<
    DeveloperProfile,
    "id" | "studio_name" | "verification_status" | "verified_at"
  > | null;
  created_at: string | null;
  deleted_at?: string | null;
}

export interface AdminUsersListResponse {
  data: AdminUserItem[];
  links?: {
    first: string | null;
    last: string | null;
    prev: string | null;
    next: string | null;
  };
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

export function isValidCalendarDate(ymd: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    return false;
  }
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export const updateCategorySettingSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3, "Nama kategori minimal 3 karakter.")
      .max(100, "Nama kategori maksimal 100 karakter.")
      .optional(),
    description: z
      .string()
      .trim()
      .min(10, "Deskripsi kategori minimal 10 karakter.")
      .max(1000, "Deskripsi kategori maksimal 1000 karakter.")
      .optional(),
    code: z
      .never({ message: "Kode kategori IGRS dikunci permanen oleh RULE-02." })
      .optional(),
    min_age: z
      .never({
        message: "Batas usia minimum IGRS dikunci permanen oleh RULE-02.",
      })
      .optional(),
    sort_order: z
      .never({ message: "Urutan kategori IGRS dikunci permanen oleh RULE-02." })
      .optional(),
    is_active: z
      .never({
        message: "Status aktif kategori IGRS dikunci permanen oleh RULE-02.",
      })
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.name === undefined && data.description === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["name"],
        message: "Minimal satu kolom kategori harus diperbarui.",
      });
    }
  });

export const storeIndicatorSchema = z.object({
  code: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "Kode indikator minimal 2 karakter.")
    .max(50, "Kode indikator maksimal 50 karakter.")
    .regex(
      /^[a-z0-9]+(?:_[a-z0-9]+)*$/,
      "Kode hanya boleh huruf kecil, angka, dan underscore tunggal.",
    ),
  name: z
    .string()
    .trim()
    .min(3, "Nama indikator minimal 3 karakter.")
    .max(150, "Nama indikator maksimal 150 karakter."),
  description: z
    .string()
    .trim()
    .min(10, "Deskripsi indikator minimal 10 karakter.")
    .max(1000, "Deskripsi indikator maksimal 1000 karakter."),
  default_min_age_category_id: z
    .number()
    .int()
    .positive("Kategori usia minimum harus valid.")
    .nullable()
    .optional(),
  sort_order: z
    .number()
    .int()
    .min(1, "Urutan minimal 1.")
    .max(65535, "Urutan maksimal 65535.")
    .nullable()
    .optional(),
  is_active: z.boolean().nullable().optional(),
});

export const updateIndicatorSchema = z
  .object({
    code: z
      .never({ message: "Kode indikator tidak dapat diubah setelah dibuat." })
      .optional(),
    name: z
      .string()
      .trim()
      .min(3, "Nama indikator minimal 3 karakter.")
      .max(150, "Nama indikator maksimal 150 karakter.")
      .optional(),
    description: z
      .string()
      .trim()
      .min(10, "Deskripsi indikator minimal 10 karakter.")
      .max(1000, "Deskripsi indikator maksimal 1000 karakter.")
      .optional(),
    default_min_age_category_id: z
      .number()
      .int()
      .positive("Kategori usia minimum harus valid.")
      .nullable()
      .optional(),
    sort_order: z
      .number()
      .int()
      .min(1, "Urutan minimal 1.")
      .max(65535, "Urutan maksimal 65535.")
      .optional(),
    is_active: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.name === undefined &&
      data.description === undefined &&
      data.default_min_age_category_id === undefined &&
      data.sort_order === undefined &&
      data.is_active === undefined
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["name"],
        message: "Minimal satu kolom indikator harus diperbarui.",
      });
    }
  });

export const ALLOWED_ROLE_SLUGS = [
  "player",
  "developer",
  "evaluator",
  "admin",
] as const;

export const updateUserRolesSchema = z.object({
  role_slugs: z
    .array(z.enum(ALLOWED_ROLE_SLUGS))
    .min(1, "Pilih minimal 1 role pengguna."),
});

export const updateUserStatusSchema = z
  .object({
    account_status: z.enum(["active", "suspended"]),
    reason: z
      .string()
      .trim()
      .max(500, "Alasan maksimal 500 karakter.")
      .nullable()
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.account_status === "suspended" &&
      (!data.reason || data.reason.length < 5)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["reason"],
        message: "Alasan penangguhan wajib diisi minimal 5 karakter.",
      });
    }
  });
