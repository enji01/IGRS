"use client";

import { CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { FormAlert } from "@/components/ui/FormAlert";
import { parseBffError, type BffErrorState } from "@/lib/bff-error";
import { registerSchema } from "@/lib/validators/auth";

export function RegisterForm() {
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorState, setErrorState] = useState<BffErrorState | null>(null);
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    setErrorState(null);

    const parsed = registerSchema.safeParse({
      full_name: fullName,
      username,
      email,
      password,
      password_confirmation: passwordConfirmation,
    });

    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;
      setErrorState({
        message: "Mohon perbaiki kolom pendaftaran yang masih belum valid.",
        fieldErrors: {
          full_name: flattened.full_name ?? [],
          username: flattened.username ?? [],
          email: flattened.email ?? [],
          password: flattened.password ?? [],
          password_confirmation: flattened.password_confirmation ?? [],
        },
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      if (!response.ok) {
        const bffError = await parseBffError(response);
        setErrorState(bffError);
        return;
      }

      setRegisteredEmail(parsed.data.email);
    } catch {
      setErrorState({
        message: "Gagal menghubungi layanan pendaftaran. Silakan coba lagi.",
        fieldErrors: {},
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  if (registeredEmail) {
    return (
      <div className="space-y-5 rounded-xl border border-state-success/30 bg-state-success-bg p-5">
        <div className="flex items-start gap-3">
          <CheckCircle2
            className="mt-0.5 h-6 w-6 shrink-0 text-state-success"
            aria-hidden="true"
          />
          <div className="space-y-2">
            <h2 className="text-base font-semibold text-ink">
              Pendaftaran Akun Berhasil
            </h2>
            <p className="text-sm leading-relaxed text-ink">
              Silakan periksa kotak masuk email{" "}
              <span className="font-semibold">{registeredEmail}</span> untuk
              membuka tautan verifikasi akun sebelum Anda masuk.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <Link
            href="/login"
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            Lanjut ke Halaman Masuk
          </Link>
        </div>
      </div>
    );
  }

  const fullNameError = errorState?.fieldErrors.full_name?.[0];
  const usernameError = errorState?.fieldErrors.username?.[0];
  const emailError = errorState?.fieldErrors.email?.[0];
  const passwordError = errorState?.fieldErrors.password?.[0];
  const confirmationError = errorState?.fieldErrors.password_confirmation?.[0];

  return (
    <div className="space-y-5">
      {errorState ? (
        <FormAlert
          variant="danger"
          title="Pendaftaran Belum Dapat Diproses"
          message={errorState.message}
        />
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="register-full-name"
            className="block text-sm font-medium text-ink"
          >
            Nama Lengkap
          </label>
          <input
            id="register-full-name"
            name="full_name"
            type="text"
            autoComplete="name"
            required
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            aria-invalid={Boolean(fullNameError)}
            aria-describedby={fullNameError ? "register-full-name-error" : undefined}
            placeholder="Contoh: Maya Kusuma"
            className="block min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20"
          />
          {fullNameError ? (
            <p id="register-full-name-error" className="text-sm text-state-danger">
              {fullNameError}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="register-username"
            className="block text-sm font-medium text-ink"
          >
            Username
          </label>
          <input
            id="register-username"
            name="username"
            type="text"
            autoComplete="username"
            required
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            aria-invalid={Boolean(usernameError)}
            aria-describedby={usernameError ? "register-username-error" : "register-username-hint"}
            placeholder="contoh: maya_player"
            className="block min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20"
          />
          <p id="register-username-hint" className="text-xs text-ink-muted">
            3–50 karakter, hanya huruf, angka, tanda hubung (-), atau garis bawah (_).
          </p>
          {usernameError ? (
            <p id="register-username-error" className="text-sm text-state-danger">
              {usernameError}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="register-email"
            className="block text-sm font-medium text-ink"
          >
            Email
          </label>
          <input
            id="register-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={Boolean(emailError)}
            aria-describedby={emailError ? "register-email-error" : undefined}
            placeholder="nama@domain.com"
            className="block min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20"
          />
          {emailError ? (
            <p id="register-email-error" className="text-sm text-state-danger">
              {emailError}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="register-password"
            className="block text-sm font-medium text-ink"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="register-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              aria-invalid={Boolean(passwordError)}
              aria-describedby={
                passwordError ? "register-password-error" : "register-password-hint"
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
          <p id="register-password-hint" className="text-xs text-ink-muted">
            Minimal 8 karakter dengan kombinasi minimal 1 huruf dan 1 angka.
          </p>
          {passwordError ? (
            <p id="register-password-error" className="text-sm text-state-danger">
              {passwordError}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="register-password-confirmation"
            className="block text-sm font-medium text-ink"
          >
            Konfirmasi Password
          </label>
          <input
            id="register-password-confirmation"
            name="password_confirmation"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            required
            value={passwordConfirmation}
            onChange={(event) => setPasswordConfirmation(event.target.value)}
            aria-invalid={Boolean(confirmationError)}
            aria-describedby={
              confirmationError ? "register-password-confirmation-error" : undefined
            }
            placeholder="Ulangi password Anda"
            className="block min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20"
          />
          {confirmationError ? (
            <p
              id="register-password-confirmation-error"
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
              <span>Mendaftarkan...</span>
            </>
          ) : (
            <span>Daftar Akun</span>
          )}
        </button>
      </form>
    </div>
  );
}
