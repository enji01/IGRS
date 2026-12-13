"use client";

import { BadgeCheck, Loader2, ShieldAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AvatarBadge } from "@/components/ui/AvatarBadge";
import { FormAlert } from "@/components/ui/FormAlert";
import { RoleBadge } from "@/components/ui/RoleBadge";
import { parseBffError, type BffErrorState } from "@/lib/bff-error";
import { profileUpdateSchema, type AuthUser } from "@/lib/validators/auth";

interface ProfileDetailsFormProps {
  initialUser: AuthUser;
}

export function ProfileDetailsForm({ initialUser }: ProfileDetailsFormProps) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser>(initialUser);
  const [fullName, setFullName] = useState(initialUser.full_name);
  const [profilePicture, setProfilePicture] = useState(
    initialUser.profile_picture ?? "",
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorState, setErrorState] = useState<BffErrorState | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    setErrorState(null);
    setSuccessMessage(null);

    const parsed = profileUpdateSchema.safeParse({
      full_name: fullName,
      profile_picture: profilePicture,
    });

    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;
      setErrorState({
        message: "Periksa kembali data profil sebelum menyimpan.",
        fieldErrors: {
          full_name: flattened.full_name ?? [],
          profile_picture: flattened.profile_picture ?? [],
        },
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: parsed.data.full_name,
          profile_picture: parsed.data.profile_picture ?? null,
        }),
      });

      if (!response.ok) {
        const bffError = await parseBffError(response);
        setErrorState(bffError);
        return;
      }

      const payload = (await response.json().catch(() => ({}))) as {
        message?: string;
        data?: AuthUser;
      };

      const nextUser: AuthUser = payload.data ?? {
        ...user,
        full_name: parsed.data.full_name,
        profile_picture: parsed.data.profile_picture ?? null,
      };

      setUser(nextUser);
      setFullName(nextUser.full_name);
      setProfilePicture(nextUser.profile_picture ?? "");
      setSuccessMessage(payload.message ?? "Profile updated successfully.");
      router.refresh();
    } catch {
      setErrorState({
        message: "Gagal menghubungi layanan profil. Silakan coba lagi.",
        fieldErrors: {},
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  const fullNameError = errorState?.fieldErrors.full_name?.[0];
  const pictureError = errorState?.fieldErrors.profile_picture?.[0];

  return (
    <section
      aria-labelledby="profile-details-heading"
      className="rounded-xl border border-border-default bg-surface p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-col gap-4 border-b border-border-default pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <AvatarBadge
            fullName={user.full_name}
            profilePicture={user.profile_picture}
            size="lg"
          />
          <div className="min-w-0 space-y-1.5">
            <h2
              id="profile-details-heading"
              className="truncate text-lg font-semibold text-ink"
            >
              {user.full_name}
            </h2>
            <p className="font-mono truncate text-sm text-ink-secondary">
              @{user.username}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              {(user.roles ?? []).map((role) => (
                <RoleBadge key={role.id} role={role} />
              ))}
            </div>
          </div>
        </div>

        <div className="shrink-0">
          {user.email_verified_at ? (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-state-success/30 bg-state-success-bg px-2.5 py-1 text-xs font-semibold text-state-success">
              <BadgeCheck className="h-4 w-4" aria-hidden="true" />
              <span>
                Email Terverifikasi (
                <span className="font-mono tabular-nums">
                  {user.email_verified_at.slice(0, 10)}
                </span>
                )
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-state-warning/30 bg-state-warning-bg px-2.5 py-1 text-xs font-semibold text-state-warning">
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              <span>Belum Terverifikasi</span>
            </span>
          )}
        </div>
      </div>

      {user.developer_profile ? (
        <div className="mt-4 rounded-lg border border-border-default bg-subtle p-3.5 text-sm">
          <p className="font-semibold text-ink">
            Studio Developer: {user.developer_profile.studio_name}
          </p>
          <p className="text-ink-secondary">
            Status verifikasi studio:{" "}
            <span className="font-medium text-ink">
              {user.developer_profile.verification_status}
            </span>
          </p>
        </div>
      ) : null}

      <div className="mt-5 space-y-4">
        {errorState ? (
          <FormAlert
            variant="danger"
            title="Pembaruan Profil Gagal"
            message={errorState.message}
          />
        ) : null}

        {successMessage ? (
          <FormAlert
            variant="success"
            title="Profil Tersimpan"
            message={successMessage}
          />
        ) : null}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="profile-username"
                className="block text-sm font-medium text-ink"
              >
                Username (Read-Only)
              </label>
              <input
                id="profile-username"
                type="text"
                readOnly
                value={user.username}
                aria-readonly="true"
                className="font-mono block min-h-11 sm:min-h-10 w-full cursor-not-allowed rounded-lg border border-border-default bg-subtle px-3.5 text-sm text-ink-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-1"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="profile-email"
                className="block text-sm font-medium text-ink"
              >
                Email (Read-Only)
              </label>
              <input
                id="profile-email"
                type="email"
                readOnly
                value={user.email}
                aria-readonly="true"
                className="block min-h-11 sm:min-h-10 w-full cursor-not-allowed rounded-lg border border-border-default bg-subtle px-3.5 text-sm text-ink-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-1"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="profile-full-name"
              className="block text-sm font-medium text-ink"
            >
              Nama Lengkap
            </label>
            <input
              id="profile-full-name"
              name="full_name"
              type="text"
              required
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              aria-invalid={Boolean(fullNameError)}
              aria-describedby={fullNameError ? "profile-full-name-error" : undefined}
              className="block min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20"
            />
            {fullNameError ? (
              <p id="profile-full-name-error" className="text-sm text-state-danger">
                {fullNameError}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="profile-picture-url"
              className="block text-sm font-medium text-ink"
            >
              URL Foto Profil
            </label>
            <input
              id="profile-picture-url"
              name="profile_picture"
              type="text"
              inputMode="url"
              value={profilePicture}
              onChange={(event) => setProfilePicture(event.target.value)}
              aria-invalid={Boolean(pictureError)}
              aria-describedby={
                pictureError ? "profile-picture-error" : "profile-picture-hint"
              }
              placeholder="https://cdn.example.com/avatar.png (kosongkan untuk hapus)"
              className="block min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20"
            />
            <p id="profile-picture-hint" className="text-xs text-ink-muted">
              Gunakan URL http/https publik maksimal 255 karakter. Kosongkan jika ingin menghapus foto profil.
            </p>
            {pictureError ? (
              <p id="profile-picture-error" className="text-sm text-state-danger">
                {pictureError}
              </p>
            ) : null}
          </div>

          <div className="pt-1">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-2 rounded-lg bg-brand-primary px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <span>Simpan Perubahan Profil</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
