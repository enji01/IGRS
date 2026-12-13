"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

interface LogoutButtonProps {
  variant?: "header" | "card";
}

export function LogoutButton({ variant = "header" }: LogoutButtonProps) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleLogout() {
    if (isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      if (!response.ok) {
        setErrorMessage("Gagal mengakhiri sesi. Silakan coba lagi.");
        return;
      }

      router.refresh();
      router.push("/login");
    } catch {
      setErrorMessage("Koneksi terputus saat keluar. Periksa jaringan Anda.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className={variant === "card" ? "flex flex-col gap-1.5 w-full sm:w-auto" : "flex flex-col items-end gap-1"}>
      <button
        type="button"
        onClick={handleLogout}
        disabled={isSubmitting}
        className={`inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-2 rounded-lg border border-border-default bg-surface px-3.5 text-sm font-medium text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-60 ${
          variant === "card" ? "w-full sm:w-auto" : ""
        }`}
      >
        <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{isSubmitting ? "Keluar..." : "Keluar"}</span>
      </button>
      {errorMessage ? (
        <p role="alert" className="text-xs font-medium text-state-danger">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
