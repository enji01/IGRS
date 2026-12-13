"use client";

import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { FormAlert } from "@/components/ui/FormAlert";
import { parseBffError, type BffErrorState } from "@/lib/bff-error";
import { updatePasswordSchema } from "@/lib/validators/auth";

export function UpdatePasswordForm() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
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

    const parsed = updatePasswordSchema.safeParse({
      current_password: currentPassword,
      password,
      password_confirmation: passwordConfirmation,
    });

    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;
      setErrorState({
        message: "Mohon periksa kembali kolom perubahan password Anda.",
        fieldErrors: {
          current_password: flattened.current_password ?? [],
          password: flattened.password ?? [],
          password_confirmation: flattened.password_confirmation ?? [],
        },
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/profile/password", {
        method: "PUT",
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

      setCurrentPassword("");
      setPassword("");
      setPasswordConfirmation("");
      setSuccessMessage(payload.message ?? "Password updated successfully.");
    } catch {
      setErrorState({
        message: "Gagal menghubungi layanan keamanan akun. Silakan coba lagi.",
        fieldErrors: {},
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  const currentPasswordError = errorState?.fieldErrors.current_password?.[0];
  const newPasswordError = errorState?.fieldErrors.password?.[0];
  const confirmationError = errorState?.fieldErrors.password_confirmation?.[0];

  return (
    <section
      aria-labelledby="update-password-heading"
      className="rounded-xl border border-border-default bg-surface p-5 shadow-xs sm:p-6"
    >
      <div className="space-y-1 border-b border-border-default pb-4">
        <h2
          id="update-password-heading"
          className="text-lg font-semibold text-ink"
        >
          Keamanan Password
        </h2>
        <p className="text-sm text-ink-secondary">
          Perbarui password Anda secara berkala. Token sesi pada perangkat lain akan dicabut setelah password berubah.
        </p>
      </div>

      <div className="mt-5 space-y-4">
        {errorState ? (
          <FormAlert
            variant="danger"
            title="Perubahan Password Gagal"
            message={errorState.message}
          />
        ) : null}

        {successMessage ? (
          <FormAlert
            variant="success"
            title="Password Diperbarui"
            message={successMessage}
          />
        ) : null}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="current-password"
              className="block text-sm font-medium text-ink"
            >
              Password Saat Ini
            </label>
            <div className="relative">
              <input
                id="current-password"
                name="current_password"
                type={showPasswords ? "text" : "password"}
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                aria-invalid={Boolean(currentPasswordError)}
                aria-describedby={
                  currentPasswordError ? "current-password-error" : undefined
                }
                className="block min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface py-2 pr-12 pl-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20"
              />
              <button
                type="button"
                onClick={() => setShowPasswords((prev) => !prev)}
                aria-label={
                  showPasswords ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"
                }
                className="absolute inset-y-0 right-0.5 my-auto inline-flex h-11 w-11 sm:h-10 sm:w-10 items-center justify-center rounded-md text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-brand-primary"
              >
                {showPasswords ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
            {currentPasswordError ? (
              <p id="current-password-error" className="text-sm text-state-danger">
                {currentPasswordError}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="new-password"
              className="block text-sm font-medium text-ink"
            >
              Password Baru
            </label>
            <input
              id="new-password"
              name="password"
              type={showPasswords ? "text" : "password"}
              autoComplete="new-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              aria-invalid={Boolean(newPasswordError)}
              aria-describedby={
                newPasswordError ? "new-password-error" : "new-password-hint"
              }
              className="block min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20"
            />
            <p id="new-password-hint" className="text-xs text-ink-muted">
              Minimal 8 karakter dengan kombinasi minimal 1 huruf dan 1 angka.
            </p>
            {newPasswordError ? (
              <p id="new-password-error" className="text-sm text-state-danger">
                {newPasswordError}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="new-password-confirmation"
              className="block text-sm font-medium text-ink"
            >
              Konfirmasi Password Baru
            </label>
            <input
              id="new-password-confirmation"
              name="password_confirmation"
              type={showPasswords ? "text" : "password"}
              autoComplete="new-password"
              required
              value={passwordConfirmation}
              onChange={(event) => setPasswordConfirmation(event.target.value)}
              aria-invalid={Boolean(confirmationError)}
              aria-describedby={
                confirmationError ? "new-password-confirmation-error" : undefined
              }
              className="block min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20"
            />
            {confirmationError ? (
              <p
                id="new-password-confirmation-error"
                className="text-sm text-state-danger"
              >
                {confirmationError}
              </p>
            ) : null}
          </div>

          <div className="pt-1">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-2 rounded-lg border border-border-default bg-surface px-5 text-sm font-semibold text-ink shadow-xs transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Memperbarui...</span>
                </>
              ) : (
                <span>Ubah Password</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
