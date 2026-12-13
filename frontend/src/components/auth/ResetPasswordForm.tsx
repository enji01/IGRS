"use client";

import { CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { FormAlert } from "@/components/ui/FormAlert";
import { parseBffError, type BffErrorState } from "@/lib/bff-error";
import { resetPasswordSchema } from "@/lib/validators/auth";

export function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = (searchParams.get("token") ?? "").trim();
  const initialEmail = searchParams.get("email") ?? "";

  const [emailOverride, setEmailOverride] = useState<string | null>(null);
  const email = emailOverride ?? initialEmail;
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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

    const parsed = resetPasswordSchema.safeParse({
      token,
      email,
      password,
      password_confirmation: passwordConfirmation,
    });

    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;
      setErrorState({
        message:
          flattened.token?.[0] ??
          "Mohon periksa kembali email dan password baru yang Anda masukkan.",
        fieldErrors: {
          token: flattened.token ?? [],
          email: flattened.email ?? [],
          password: flattened.password ?? [],
          password_confirmation: flattened.password_confirmation ?? [],
        },
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      if (!response.ok) {
        const bffError = await parseBffError(response);
        setErrorState(bffError);
        return;
      }

      const payload = (await response.json().catch(() => ({}))) as {
        message?: string;
      };

      setSuccessMessage(
        payload.message ??
          "Password Anda telah diperbarui. Silakan masuk dengan password baru.",
      );
      setPassword("");
      setPasswordConfirmation("");
    } catch {
      setErrorState({
        message: "Gagal menghubungi layanan reset password. Silakan coba lagi.",
        fieldErrors: {},
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  if (successMessage) {
    return (
      <div className="space-y-5 rounded-xl border border-state-success/30 bg-state-success-bg p-5">
        <div className="flex items-start gap-3">
          <CheckCircle2
            className="mt-0.5 h-6 w-6 shrink-0 text-state-success"
            aria-hidden="true"
          />
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">
              Password Berhasil Direset
            </h2>
            <p className="text-sm leading-relaxed text-ink">{successMessage}</p>
          </div>
        </div>
        <Link
          href="/login"
          className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        >
          Masuk dengan Password Baru
        </Link>
      </div>
    );
  }

  const tokenError = errorState?.fieldErrors.token?.[0];
  const emailError = errorState?.fieldErrors.email?.[0];
  const passwordError = errorState?.fieldErrors.password?.[0];
  const confirmationError = errorState?.fieldErrors.password_confirmation?.[0];

  const alertMessage = errorState
    ? tokenError && tokenError !== errorState.message
      ? `${errorState.message} (${tokenError})`
      : errorState.message
    : "";

  return (
    <div className="space-y-5">
      {!token && !errorState ? (
        <FormAlert
          variant="warning"
          title="Token Reset Tidak Ditemukan"
          message="Tautan reset password ini tidak memuat parameter token yang valid. Ajukan ulang permintaan reset password jika diperlukan."
        >
          <Link
            href="/forgot-password"
            className="inline-flex rounded-sm text-sm font-semibold text-brand-primary underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            Minta tautan reset baru
          </Link>
        </FormAlert>
      ) : null}

      {errorState ? (
        <FormAlert
          variant="danger"
          title={
            errorState.code === "ACCOUNT_SUSPENDED"
              ? "Akun Ditangguhkan"
              : "Reset Password Gagal"
          }
          message={alertMessage}
        />
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="reset-email"
            className="block text-sm font-medium text-ink"
          >
            Email
          </label>
          <input
            id="reset-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmailOverride(event.target.value)}
            aria-invalid={Boolean(emailError)}
            aria-describedby={emailError ? "reset-email-error" : undefined}
            placeholder="nama@domain.com"
            className="block min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20"
          />
          {emailError ? (
            <p id="reset-email-error" className="text-sm text-state-danger">
              {emailError}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="reset-password"
            className="block text-sm font-medium text-ink"
          >
            Password Baru
          </label>
          <div className="relative">
            <input
              id="reset-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              aria-invalid={Boolean(passwordError)}
              aria-describedby={
                passwordError ? "reset-password-error" : "reset-password-hint"
              }
              placeholder="Minimal 8 karakter, huruf & angka"
              className="block min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface py-2 pr-12 pl-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={
                showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"
              }
              className="absolute inset-y-0 right-0.5 my-auto inline-flex h-11 w-11 sm:h-10 sm:w-10 items-center justify-center rounded-md text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-brand-primary"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          <p id="reset-password-hint" className="text-xs text-ink-muted">
            Minimal 8 karakter dengan kombinasi minimal 1 huruf dan 1 angka.
          </p>
          {passwordError ? (
            <p id="reset-password-error" className="text-sm text-state-danger">
              {passwordError}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="reset-password-confirmation"
            className="block text-sm font-medium text-ink"
          >
            Konfirmasi Password Baru
          </label>
          <input
            id="reset-password-confirmation"
            name="password_confirmation"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            required
            value={passwordConfirmation}
            onChange={(event) => setPasswordConfirmation(event.target.value)}
            aria-invalid={Boolean(confirmationError)}
            aria-describedby={
              confirmationError ? "reset-password-confirmation-error" : undefined
            }
            placeholder="Ulangi password baru Anda"
            className="block min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20"
          />
          {confirmationError ? (
            <p
              id="reset-password-confirmation-error"
              className="text-sm text-state-danger"
            >
              {confirmationError}
            </p>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex min-h-11 sm:min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Menyimpan...</span>
            </>
          ) : (
            <span>Simpan Password Baru</span>
          )}
        </button>
      </form>
    </div>
  );
}
