import { z } from "zod";
import { sanitizeAvatarUrl } from "@/lib/avatar-url";
import type { components } from "@/types/openapi";

export type AuthUser = components["schemas"]["UserResource"];
export type AuthRole = components["schemas"]["RoleResource"];

export const ROLE_DISPLAY_NAMES: Record<string, string> = {
  player: "Player",
  developer: "Developer",
  evaluator: "Evaluator",
  admin: "Administrator",
};

export function getRoleDisplayName(role: Pick<AuthRole, "slug" | "name">): string {
  return ROLE_DISPLAY_NAMES[role.slug.toLowerCase()] ?? role.name;
}

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Masukkan alamat email yang valid.")
  .max(255, "Email maksimal 255 karakter.");

const passwordComplexitySchema = z
  .string()
  .min(8, "Password minimal 8 karakter.")
  .regex(/[A-Za-z]/, "Password wajib mengandung minimal 1 huruf.")
  .regex(/[0-9]/, "Password wajib mengandung minimal 1 angka.");

export const registerSchema = z
  .object({
    full_name: z
      .string()
      .trim()
      .min(2, "Nama lengkap minimal 2 karakter.")
      .max(120, "Nama lengkap maksimal 120 karakter."),
    username: z
      .string()
      .trim()
      .min(3, "Username minimal 3 karakter.")
      .max(50, "Username maksimal 50 karakter.")
      .regex(
        /^[A-Za-z0-9_-]+$/,
        "Username hanya boleh berisi huruf, angka, tanda hubung (-), atau garis bawah (_).",
      ),
    email: emailSchema,
    password: passwordComplexitySchema,
    password_confirmation: z.string().min(1, "Konfirmasi password wajib diisi."),
  })
  .refine((data) => data.password === data.password_confirmation, {
    path: ["password_confirmation"],
    message: "Konfirmasi password tidak cocok.",
  });

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password wajib diisi."),
});

export const resendVerificationSchema = z.object({
  email: emailSchema,
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(1, "Token reset password tidak boleh kosong."),
    email: emailSchema,
    password: passwordComplexitySchema,
    password_confirmation: z.string().min(1, "Konfirmasi password wajib diisi."),
  })
  .refine((data) => data.password === data.password_confirmation, {
    path: ["password_confirmation"],
    message: "Konfirmasi password tidak cocok.",
  });

export const verifyEmailQuerySchema = z.object({
  id: z.string().regex(/^\d+$/, "Parameter id verifikasi tidak valid."),
  hash: z.string().regex(/^[a-f0-9]{40}$/i, "Parameter hash verifikasi tidak valid."),
  expires: z.string().regex(/^\d+$/, "Parameter expires verifikasi tidak valid."),
  signature: z.string().trim().min(1, "Parameter signature verifikasi wajib ada."),
});

export const profileUpdateSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, "Nama lengkap minimal 2 karakter.")
    .max(120, "Nama lengkap maksimal 120 karakter."),
  profile_picture: z.preprocess(
    (value) => {
      if (typeof value !== "string") {
        return value;
      }
      const trimmed = value.trim();
      return trimmed === "" ? null : trimmed;
    },
    z
      .string()
      .max(255, "URL foto profil maksimal 255 karakter.")
      .refine((value) => sanitizeAvatarUrl(value) !== null, {
        message: "URL foto profil harus http/https publik yang valid (bukan IP privat/localhost).",
      })
      .nullable()
      .optional(),
  ),
});

export const updatePasswordSchema = z
  .object({
    current_password: z.string().min(1, "Password saat ini wajib diisi."),
    password: passwordComplexitySchema,
    password_confirmation: z.string().min(1, "Konfirmasi password baru wajib diisi."),
  })
  .refine((data) => data.password === data.password_confirmation, {
    path: ["password_confirmation"],
    message: "Konfirmasi password baru tidak cocok.",
  });
