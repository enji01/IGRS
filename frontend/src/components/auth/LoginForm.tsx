"use client";

import { Eye, EyeOff, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { FormAlert } from "@/components/ui/FormAlert";
import { parseBffError, type BffErrorState } from "@/lib/bff-error";
import { sanitizeRedirectPath } from "@/lib/redirect";
import { loginSchema } from "@/lib/validators/auth";

const REASON_BANNERS: Record<
  string,
  { variant: "warning" | "danger" | "info"; title: string; message: string }
> = {
  expired: {
    variant: "warning",
    title: "Sesi Berakhir",
    message: "Sesi login Anda telah berakhir atau tidak lagi valid. Silakan masuk kembali.",
  },
  suspended: {
    variant: "danger",
    title: "Akun Ditangguhkan",
    message:
      "Akun Anda sedang ditangguhkan oleh administrator. Hubungi administrator IGRS untuk informasi lebih lanjut.",
  },
  unverified: {
    variant: "warning",
    title: "Email Belum Diverifikasi",
    message: "Silakan verifikasi alamat email Anda sebelum mengakses halaman terlindungi.",
  },
};

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [errorState, setErrorState] = useState<BffErrorState | null>(null);
  const [resendNotice, setResendNotice] = useState<string | null>(null);

  const reasonKey = searchParams.get("reason") ?? "";
  const reasonBanner = REASON_BANNERS[reasonKey] ?? null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    setErrorState(null);
    setResendNotice(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;
      setErrorState({
        message: "Periksa kembali email dan password yang Anda masukkan.",
        fieldErrors: {
          email: flattened.email ?? [],
          password: flattened.password ?? [],
        },
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      if (!response.ok) {
        const bffError = await parseBffError(response);
        setErrorState(bffError);
        return;
      }

      const safeTarget = sanitizeRedirectPath(searchParams.get("redirect"));
      router.refresh();
      router.push(safeTarget);
    } catch {
      setErrorState({
        message: "Tidak dapat terhubung ke layanan autentikasi. Silakan coba lagi.",
        fieldErrors: {},
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleResendVerification() {
    if (isResending) {
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setErrorState({
        message: "Masukkan alamat email Anda terlebih dahulu untuk mengirim ulang verifikasi.",
        fieldErrors: { email: ["Email wajib diisi untuk kirim ulang verifikasi."] },
      });
      return;
    }

    setIsResending(true);
    setResendNotice(null);

    try {
      const response = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: normalizedEmail }),
      });

      if (!response.ok) {
        const bffError = await parseBffError(response);
        setErrorState(bffError);
        return;
      }

      const payload = (await response.json().catch(() => ({}))) as {
        message?: string;
      };

      setResendNotice(
        payload.message
          ? `${payload.message} Silakan periksa kotak masuk email Anda untuk tautan verifikasi.`
          : "Silakan periksa kotak masuk email Anda untuk tautan verifikasi.",
      );
    } catch {
      setErrorState({
        message: "Gagal mengirim ulang tautan verifikasi. Silakan coba beberapa saat lagi.",
        fieldErrors: {},
      });
    } finally {
      setIsResending(false);
    }
  }

  const emailError = errorState?.fieldErrors.email?.[0];
  const passwordError = errorState?.fieldErrors.password?.[0];
  const isUnverifiedError = errorState?.code === "EMAIL_NOT_VERIFIED";

  return (
    <div className="space-y-5">
      {reasonBanner && !errorState ? (
        <FormAlert
          variant={reasonBanner.variant}
          title={reasonBanner.title}
          message={reasonBanner.message}
        />
      ) : null}

      {errorState ? (
        <FormAlert
          variant={isUnverifiedError ? "warning" : "danger"}
          title={isUnverifiedError ? "Verifikasi Email Diperlukan" : "Gagal Masuk"}
          message={errorState.message}
        >
          {isUnverifiedError ? (
            <div className="pt-1">
              <button
                type="button"
                onClick={handleResendVerification}
                disabled={isResending}
                className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-2 rounded-lg border border-state-warning bg-surface px-3.5 text-sm font-semibold text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isResending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Mengirim ulang...</span>
                  </>
                ) : (
                  <span>Kirim Ulang Link Verifikasi</span>
                )}
              </button>
            </div>
          ) : null}
        </FormAlert>
      ) : null}

      {resendNotice ? (
        <FormAlert
          variant="info"
          title="Permintaan Verifikasi Diproses"
          message={resendNotice}
        />
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="login-email"
            className="block text-sm font-medium text-ink"
          >
            Email
          </label>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={Boolean(emailError)}
            aria-describedby={emailError ? "login-email-error" : undefined}
            placeholder="nama@domain.com"
            className="block min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20"
          />
          {emailError ? (
            <p id="login-email-error" className="text-sm text-state-danger">
              {emailError}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="login-password"
              className="block text-sm font-medium text-ink"
            >
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-sm font-medium text-brand-primary hover:text-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              Lupa password?
            </Link>
          </div>
          <div className="relative">
            <input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              aria-invalid={Boolean(passwordError)}
              aria-describedby={passwordError ? "login-password-error" : undefined}
              placeholder="Masukkan password Anda"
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
          {passwordError ? (
            <p id="login-password-error" className="text-sm text-state-danger">
              {passwordError}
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
              <span>Memproses...</span>
            </>
          ) : (
            <span>Masuk</span>
          )}
        </button>
      </form>
    </div>
  );
}
