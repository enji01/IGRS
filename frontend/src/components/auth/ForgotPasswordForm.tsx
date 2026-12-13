"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { FormAlert } from "@/components/ui/FormAlert";
import { parseBffError, type BffErrorState } from "@/lib/bff-error";
import { forgotPasswordSchema } from "@/lib/validators/auth";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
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

    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;
      setErrorState({
        message: "Masukkan alamat email yang valid.",
        fieldErrors: { email: flattened.email ?? [] },
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/forgot-password", {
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
          "Jika alamat email tersebut terdaftar, tautan reset password telah dikirim.",
      );
    } catch {
      setErrorState({
        message: "Gagal menghubungi layanan reset password. Silakan coba lagi.",
        fieldErrors: {},
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  const emailError = errorState?.fieldErrors.email?.[0];

  return (
    <div className="space-y-5">
      {errorState ? (
        <FormAlert
          variant="danger"
          title="Permintaan Gagal"
          message={errorState.message}
        />
      ) : null}

      {successMessage ? (
        <FormAlert
          variant="info"
          title="Permintaan Diterima"
          message={successMessage}
        />
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="forgot-email"
            className="block text-sm font-medium text-ink"
          >
            Email
          </label>
          <input
            id="forgot-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={Boolean(emailError)}
            aria-describedby={emailError ? "forgot-email-error" : undefined}
            placeholder="nama@domain.com"
            className="block min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20"
          />
          {emailError ? (
            <p id="forgot-email-error" className="text-sm text-state-danger">
              {emailError}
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
              <span>Mengirim tautan...</span>
            </>
          ) : (
            <span>Kirim Tautan Reset Password</span>
          )}
        </button>

        <p className="text-center text-sm text-ink-secondary">
          Ingat password Anda?{" "}
          <Link
            href="/login"
            className="rounded-sm font-semibold text-brand-primary hover:text-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            Kembali ke halaman masuk
          </Link>
        </p>
      </form>
    </div>
  );
}
