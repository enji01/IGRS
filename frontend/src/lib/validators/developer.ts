import { z } from "zod";
import { sanitizeExternalHttpUrl } from "@/lib/external-url";
import type { components, paths } from "@/types/openapi";

export type DeveloperProfile = components["schemas"]["DeveloperProfileResource"];
export type DeveloperVerificationStatus = DeveloperProfile["verification_status"];
export type AdminQueueStatusFilter = DeveloperVerificationStatus | "all";

export interface AdminDeveloperQueueMeta {
  current_page: number;
  from: number | null;
  last_page: number;
  per_page: number;
  to: number | null;
  total: number;
  links?: {
    url: string | null;
    label: string;
    active: boolean;
  }[];
  path?: string | null;
}

export interface AdminDeveloperQueueResponse {
  data: DeveloperProfile[];
  links?: {
    first: string | null;
    last: string | null;
    prev: string | null;
    next: string | null;
  };
  meta: AdminDeveloperQueueMeta;
}

type OpenApiAdminQueueQuery = NonNullable<
  paths["/v1/admin/developers"]["get"]["parameters"]["query"]
>;

export type AdminDeveloperQueueQueryParams = OpenApiAdminQueueQuery & {
  page?: number;
};

function emptyToNull(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function emptyOrNullToUndefined(value: unknown): unknown {
  if (value === null || value === undefined) {
    return undefined;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed;
  }
  return value;
}

const studioNameField = z
  .string()
  .trim()
  .min(2, "Nama studio minimal 2 karakter.")
  .max(150, "Nama studio maksimal 150 karakter.");

const countryField = z
  .string()
  .trim()
  .min(2, "Negara minimal 2 karakter.")
  .max(100, "Negara maksimal 100 karakter.");

const contactEmailField = z
  .string()
  .trim()
  .toLowerCase()
  .email("Masukkan email kontak studio yang valid.")
  .max(255, "Email kontak maksimal 255 karakter.");

const websiteUrlField = z.preprocess(
  emptyToNull,
  z
    .string()
    .max(255, "URL website maksimal 255 karakter.")
    .refine((value) => sanitizeExternalHttpUrl(value) !== null, {
      message: "URL website wajib diawali http:// atau https:// yang valid.",
    })
    .nullable(),
);

const contactPhoneField = z.preprocess(
  emptyToNull,
  z.string().max(50, "Nomor telepon maksimal 50 karakter.").nullable(),
);

const supportingNoteField = z.preprocess(
  emptyToNull,
  z
    .string()
    .max(2000, "Catatan dokumen pendukung maksimal 2000 karakter.")
    .nullable(),
);

export const developerProfileSubmissionSchema = z.object({
  studio_name: studioNameField,
  country: countryField,
  website_url: websiteUrlField.optional().default(null),
  contact_email: contactEmailField,
  contact_phone: contactPhoneField.optional().default(null),
  supporting_document_note: supportingNoteField.optional().default(null),
});

export const developerVerifiedContactsSchema = z.object({
  website_url: websiteUrlField.optional().default(null),
  contact_email: contactEmailField,
  contact_phone: contactPhoneField.optional().default(null),
  supporting_document_note: supportingNoteField.optional().default(null),
});

export const developerProfileUpdateBffSchema = z
  .object({
    studio_name: studioNameField.optional(),
    country: countryField.optional(),
    website_url: websiteUrlField.optional(),
    contact_email: contactEmailField.optional(),
    contact_phone: contactPhoneField.optional(),
    supporting_document_note: supportingNoteField.optional(),
  })
  .refine(
    (payload) => Object.values(payload).some((value) => value !== undefined),
    {
      message: "Minimal satu field profil studio wajib dikirim untuk diperbarui.",
    },
  );

export const adminDeveloperQueueQuerySchema = z.object({
  verification_status: z.preprocess(
    (value) => {
      const cleaned = emptyOrNullToUndefined(value);
      return typeof cleaned === "string" ? cleaned.toLowerCase() : cleaned;
    },
    z.enum(["pending", "verified", "rejected", "all"]).optional(),
  ),
  search: z.preprocess(
    emptyOrNullToUndefined,
    z.string().max(100, "Kata kunci pencarian maksimal 100 karakter.").optional(),
  ),
  per_page: z.preprocess(
    emptyOrNullToUndefined,
    z.coerce
      .number()
      .int("per_page harus berupa bilangan bulat.")
      .min(1, "per_page minimal 1.")
      .max(100, "per_page maksimal 100.")
      .optional(),
  ),
  page: z.preprocess(
    emptyOrNullToUndefined,
    z.coerce
      .number()
      .int("page harus berupa bilangan bulat.")
      .min(1, "page minimal 1.")
      .optional(),
  ),
});

export const verifyDeveloperSchema = z
  .object({
    verification_status: z.enum(["verified", "rejected"]),
    rejection_reason: z.preprocess(
      emptyToNull,
      z
        .string()
        .max(1000, "Alasan penolakan maksimal 1000 karakter.")
        .nullable()
        .optional(),
    ),
  })
  .superRefine((data, ctx) => {
    if (data.verification_status === "rejected") {
      const trimmed = (data.rejection_reason ?? "").trim();
      if (trimmed.length < 10) {
        ctx.addIssue({
          code: "custom",
          path: ["rejection_reason"],
          message: "Alasan penolakan minimal 10 karakter.",
        });
      }
    }
  });
