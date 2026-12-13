"use client";

import { CheckCircle2, Loader2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { FormAlert } from "@/components/ui/FormAlert";
import { parseBffError } from "@/lib/bff-error";
import {
  resendVerificationSchema,
  verifyEmailQuerySchema,
} from "@/lib/validators/auth";

type VerificationOutcome =
  | {
      key: string;
      status: "verified";
      message: string;
    }
  | {
      key: string;
      status: "error";
      message: string;
    };

async function performVerificationRequest(
  normalizedQuery: string,
): Promise<VerificationOutcome> {
  try {
    const response = await fetch(`/api/auth/verify-email?${normalizedQuery}`, {
      method: "GET",
      headers: { Accept: "application/json" },
    });

    if (!response.ok) {
      const bffError = await parseBffError(response);
      return {
        key: normalizedQuery,
        status: "error",
        message: bffError.message,
      };
    }

    const payload = (await response.json().catch(() => ({}))) as {
      message?: string;
    };

    return {
      key: normalizedQuery,
      status: "verified",
      message:
        payload.message ?? "Alamat email Anda telah berhasil diverifikasi.",
    };
  } catch {
    return {
      key: normalizedQuery,
      status: "error",
      message:
        "Tidak dapat menghubungi layanan verifikasi email. Silakan coba lagi.",
    };
  }
}

export function VerifyEmailClient() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id") ?? "";
  const hash = searchParams.get("hash") ?? "";
  const expires = searchParams.get("expires") ?? "";
  const signature = searchParams.get("signature") ?? "";

  const parsedQuery = verifyEmailQuerySchema.safeParse({
    id,
    hash,
    expires,
    signature,
  });

  const normalizedQuery = parsedQuery.success
    ? new URLSearchParams(parsedQuery.data).toString()
    : "";

  const inFlightRef = useRef<{
    key: string;
    promise: Promise<VerificationOutcome>;
  } | null>(null);
  const [outcome, setOutcome] = useState<VerificationOutcome | null>(null);
  const [resendEmail, setResendEmail] = useState("");
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);

  useEffect(() => {
    if (!parsedQuery.success || !normalizedQuery) {
      return;
    }

    if (!inFlightRef.current || inFlightRef.current.key !== normalizedQuery) {
      inFlightRef.current = {
        key: normalizedQuery,
        promise: performVerificationRequest(normalizedQuery),
      };
    }

    let cancelled = false;
    void inFlightRef.current.promise.then((result) => {
      if (!cancelled) {
        setOutcome(result);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [normalizedQuery, parsedQuery.success]);

  async function handleResend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isResending) {
      return;
    }

    setResendMessage(null);
    setResendError(null);

    const parsed = resendVerificationSchema.safeParse({ email: resendEmail });
    if (!parsed.success) {
      setResendError(
        parsed.error.flatten().fieldErrors.email?.[0] ??
          "Masukkan alamat email yang valid.",
      );
      return;
    }

    setIsResending(true);
    try {
      const response = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      if (!response.ok) {
        const bffError = await parseBffError(response);
        setResendError(bffError.message);
        return;
      }

      setResendMessage(
        "Jika email terdaftar dan belum terverifikasi, tautan verifikasi terbaru telah dikirim ke kotak masuk Anda.",
      );
    } catch {
      setResendError("Gagal mengirim ulang tautan verifikasi.");
    } finally {
      setIsResending(false);
    }
  }

  if (!parsedQuery.success) {
    return (
      <div className="space-y-5">
        <FormAlert
          variant="warning"
          title="Tautan Verifikasi Tidak Lengkap"
          message="Parameter verifikasi email tidak lengkap atau sudah tidak valid. Anda dapat meminta tautan verifikasi baru di bawah ini."
        />

        {renderResendBox()}
      </div>
    );
  }

  const activeOutcome =
    outcome && outcome.key === normalizedQuery ? outcome : null;

  if (!activeOutcome) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-border-default bg-subtle p-6 text-center">
        <Loader2
          className="h-6 w-6 animate-spin text-brand-primary"
          aria-hidden="true"
        />
        <p className="text-sm font-medium text-ink">
          Memverifikasi tanda tangan tautan email Anda...
        </p>
      </div>
    );
  }

  if (activeOutcome.status === "verified") {
    return (
      <div className="space-y-5 rounded-xl border border-state-success/30 bg-state-success-bg p-5">
        <div className="flex items-start gap-3">
          <CheckCircle2
            className="mt-0.5 h-6 w-6 shrink-0 text-state-success"
            aria-hidden="true"
          />
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">
              Email Berhasil Diverifikasi
            </h2>
            <p className="text-sm leading-relaxed text-ink">
              {activeOutcome.message}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/login"
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            Masuk ke Akun
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg border border-border-default bg-surface px-4 text-sm font-medium text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            Buka Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <FormAlert
        variant="danger"
        title="Verifikasi Email Gagal"
        message={activeOutcome.message}
      />
      {renderResendBox()}
    </div>
  );

  function renderResendBox() {
    return (
      <form
        onSubmit={handleResend}
        noValidate
        className="space-y-4 rounded-xl border border-border-default bg-subtle p-4"
      >
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-ink">
            Kirim Ulang Tautan Verifikasi
          </h2>
          <p className="text-sm text-ink-secondary">
            Masukkan email akun Anda untuk menerima tautan verifikasi baru.
          </p>
        </div>

        {resendError ? <FormAlert variant="danger" message={resendError} /> : null}
        {resendMessage ? <FormAlert variant="info" message={resendMessage} /> : null}

        <div className="space-y-1.5">
          <label
            htmlFor="resend-email"
            className="block text-sm font-medium text-ink"
          >
            Email
          </label>
          <input
            id="resend-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            aria-required="true"
            aria-invalid={Boolean(resendError)}
            aria-describedby={resendError ? "resend-email-error" : undefined}
            value={resendEmail}
            onChange={(event) => setResendEmail(event.target.value)}
            placeholder="nama@domain.com"
            className="block min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20"
          />
          {resendError ? (
            <p id="resend-email-error" className="text-sm text-state-danger">
              {resendError}
            </p>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={isResending}
          className="inline-flex min-h-11 sm:min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isResending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Mengirim...</span>
            </>
          ) : (
            <span>Kirim Ulang Tautan Verifikasi</span>
          )}
        </button>
      </form>
    );
  }
}
