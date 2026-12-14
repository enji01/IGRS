"use client";

import { Building2, ExternalLink, Loader2, Lock } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { VerificationStatusBadge } from "@/components/developer/VerificationStatusBadge";
import { FormAlert } from "@/components/ui/FormAlert";
import { parseBffError, type BffErrorState } from "@/lib/bff-error";
import type { DeveloperRegistrationInitialState } from "@/lib/developer-server";
import { sanitizeExternalHttpUrl } from "@/lib/external-url";
import {
  developerProfileSubmissionSchema,
  developerVerifiedContactsSchema,
  type DeveloperProfile,
} from "@/lib/validators/developer";

interface DeveloperRegistrationPanelProps {
  initialState: DeveloperRegistrationInitialState;
  defaultContactEmail: string;
}

function getInitialFields(
  initialState: DeveloperRegistrationInitialState,
  defaultContactEmail: string,
) {
  if (initialState.status === "ready") {
    const p = initialState.profile;
    return {
      studioName: p.studio_name,
      country: p.country,
      websiteUrl: p.website_url ?? "",
      contactEmail: p.contact_email,
      contactPhone: p.contact_phone ?? "",
      supportingNote: p.supporting_document_note ?? "",
    };
  }

  return {
    studioName: "",
    country: "",
    websiteUrl: "",
    contactEmail: defaultContactEmail,
    contactPhone: "",
    supportingNote: "",
  };
}

export function DeveloperRegistrationPanel({
  initialState,
  defaultContactEmail,
}: DeveloperRegistrationPanelProps) {
  const router = useRouter();
  const [viewState, setViewState] =
    useState<DeveloperRegistrationInitialState>(initialState);

  const initialFields = getInitialFields(initialState, defaultContactEmail);
  const [studioName, setStudioName] = useState(initialFields.studioName);
  const [country, setCountry] = useState(initialFields.country);
  const [websiteUrl, setWebsiteUrl] = useState(initialFields.websiteUrl);
  const [contactEmail, setContactEmail] = useState(initialFields.contactEmail);
  const [contactPhone, setContactPhone] = useState(initialFields.contactPhone);
  const [supportingNote, setSupportingNote] = useState(
    initialFields.supportingNote,
  );

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorState, setErrorState] = useState<BffErrorState | null>(null);
  const [isSessionExpired, setIsSessionExpired] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  function syncFromProfile(profile: DeveloperProfile) {
    setStudioName(profile.studio_name);
    setCountry(profile.country);
    setWebsiteUrl(profile.website_url ?? "");
    setContactEmail(profile.contact_email);
    setContactPhone(profile.contact_phone ?? "");
    setSupportingNote(profile.supporting_document_note ?? "");
    setViewState({ status: "ready", profile });
  }

  if (viewState.status === "archived") {
    return (
      <section className="rounded-xl border border-border-default bg-surface p-5 shadow-xs sm:p-6">
        <FormAlert
          variant="warning"
          title="Profil Studio Diarsipkan"
          message={viewState.message}
        />
      </section>
    );
  }

  if (viewState.status === "error") {
    return (
      <section className="space-y-4 rounded-xl border border-border-default bg-surface p-5 shadow-xs sm:p-6">
        <FormAlert
          variant="danger"
          title="Gagal Memuat Profil Studio"
          message={viewState.message}
        />
        <div>
          <a
            href="/developer/register"
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            Muat Ulang Halaman
          </a>
        </div>
      </section>
    );
  }

  const profile = viewState.status === "ready" ? viewState.profile : null;
  const verificationStatus = profile?.verification_status ?? null;
  const isPendingLocked = verificationStatus === "pending";
  const isVerified = verificationStatus === "verified";
  const isRejected = verificationStatus === "rejected";
  const safeProfileUrl = profile
    ? sanitizeExternalHttpUrl(profile.website_url)
    : null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting || isPendingLocked) {
      return;
    }

    setErrorState(null);
    setIsSessionExpired(false);
    setSuccessMessage(null);

    if (isVerified) {
      const parsed = developerVerifiedContactsSchema.safeParse({
        website_url: websiteUrl,
        contact_email: contactEmail,
        contact_phone: contactPhone,
        supporting_document_note: supportingNote,
      });

      if (!parsed.success) {
        const flat = parsed.error.flatten().fieldErrors;
        setErrorState({
          message: "Periksa kembali informasi kontak studio Anda.",
          fieldErrors: {
            website_url: flat.website_url ?? [],
            contact_email: flat.contact_email ?? [],
            contact_phone: flat.contact_phone ?? [],
            supporting_document_note: flat.supporting_document_note ?? [],
          },
        });
        return;
      }

      await submitRequest("PATCH", parsed.data);
      return;
    }

    const parsed = developerProfileSubmissionSchema.safeParse({
      studio_name: studioName,
      country,
      website_url: websiteUrl,
      contact_email: contactEmail,
      contact_phone: contactPhone,
      supporting_document_note: supportingNote,
    });

    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setErrorState({
        message: "Periksa kembali data pendaftaran studio sebelum mengirim.",
        fieldErrors: {
          studio_name: flat.studio_name ?? [],
          country: flat.country ?? [],
          website_url: flat.website_url ?? [],
          contact_email: flat.contact_email ?? [],
          contact_phone: flat.contact_phone ?? [],
          supporting_document_note: flat.supporting_document_note ?? [],
        },
      });
      return;
    }

    const method = isRejected ? "PATCH" : "POST";
    await submitRequest(method, parsed.data);
  }

  async function submitRequest(method: "POST" | "PATCH", payloadBody: unknown) {
    setIsSubmitting(true);
    try {
      const response = await fetch("/api/developer/profile", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadBody),
      });

      if (!response.ok) {
        if (response.status === 401) {
          setIsSessionExpired(true);
          setErrorState({
            message:
              "Sesi login Anda telah berakhir. Silakan masuk kembali untuk melanjutkan.",
            fieldErrors: {},
          });
          return;
        }
        const bffError = await parseBffError(response);
        if (bffError.code === "DEVELOPER_PROFILE_ARCHIVED") {
          setViewState({ status: "archived", message: bffError.message });
          return;
        }
        setErrorState(bffError);
        if (
          bffError.code === "DEVELOPER_PROFILE_ALREADY_EXISTS" ||
          bffError.code === "DEVELOPER_PROFILE_LOCKED"
        ) {
          router.refresh();
        }
        return;
      }

      const payload = (await response.json().catch(() => ({}))) as {
        message?: string;
        data?: DeveloperProfile;
      };

      if (payload.data) {
        syncFromProfile(payload.data);
      }
      setSuccessMessage(
        payload.message ?? "Profil studio developer berhasil disimpan.",
      );
      router.refresh();
    } catch {
      setErrorState({
        message: "Gagal menghubungi layanan verifikasi studio. Silakan coba lagi.",
        fieldErrors: {},
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  const fieldErrors = errorState?.fieldErrors ?? {};

  return (
    <section
      aria-labelledby="developer-register-heading"
      className="space-y-6 rounded-xl border border-border-default bg-surface p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-col gap-3 border-b border-border-default pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-subtle text-brand-primary">
            <Building2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-1">
            <h2
              id="developer-register-heading"
              className="break-words text-lg font-semibold text-ink"
            >
              {profile ? profile.studio_name : "Formulir Profil Studio Developer"}
            </h2>
            <p className="text-sm text-ink-secondary">
              {profile
                ? "Pantau status verifikasi studio dan kelola kontak operasional Anda."
                : "Daftarkan studio Anda agar Administrator dapat memverifikasi dan mengaktifkan izin pengajuan game."}
            </p>
          </div>
        </div>

        {verificationStatus ? (
          <div className="shrink-0">
            <VerificationStatusBadge status={verificationStatus} />
          </div>
        ) : null}
      </div>

      {profile ? (
        <dl className="grid gap-3 rounded-lg border border-border-default bg-subtle p-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs font-medium text-ink-muted">Website Resmi</dt>
            <dd className="mt-1 break-words font-medium text-ink">
              {safeProfileUrl ? (
                <a
                  href={safeProfileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-brand-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                >
                  <span className="break-words">{safeProfileUrl}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
              ) : profile.website_url ? (
                <span className="text-ink-muted">Tautan tidak valid</span>
              ) : (
                <span className="text-ink-muted">Belum diisi</span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-ink-muted">Terverifikasi Pada</dt>
            <dd className="mt-1 font-mono text-xs font-medium text-ink tabular-nums">
              {profile.verified_at ? profile.verified_at.slice(0, 10) : "-"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-ink-muted">Pembaruan Terakhir</dt>
            <dd className="mt-1 font-mono text-xs font-medium text-ink tabular-nums">
              {profile.updated_at ? profile.updated_at.slice(0, 10) : "-"}
            </dd>
          </div>
        </dl>
      ) : null}

      {isPendingLocked ? (
        <FormAlert
          variant="info"
          title="Pengajuan Sedang Ditinjau Administrator"
          message="Data studio dikunci sementara selama status menunggu verifikasi. Anda akan mendapatkan hak akses Developer segera setelah disetujui."
        />
      ) : null}

      {isRejected ? (
        <FormAlert
          variant="danger"
          title="Pengajuan Studio Ditolak"
          message={
            profile?.rejection_reason ??
            "Pengajuan studio memerlukan perbaikan data sebelum diverifikasi kembali."
          }
        />
      ) : null}

      {isVerified ? (
        <FormAlert
          variant="success"
          title="Studio Terverifikasi"
          message="Nama studio dan negara dikunci secara permanen. Anda masih dapat memperbarui informasi kontak operasional di bawah ini."
        />
      ) : null}

      {errorState ? (
        <FormAlert variant="danger" message={errorState.message}>
          {isSessionExpired ? (
            <div>
              <Link
                href="/login?redirect=/developer/register"
                className="inline-flex min-h-10 items-center rounded-lg bg-brand-primary px-3.5 text-sm font-semibold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
              >
                Masuk Ulang
              </Link>
            </div>
          ) : null}
        </FormAlert>
      ) : null}

      {successMessage ? (
        <FormAlert variant="success" message={successMessage} />
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="studio-name"
              className="flex items-center gap-1.5 text-sm font-medium text-ink"
            >
              <span>Nama Studio</span>
              {isVerified ? (
                <Lock className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              ) : null}
            </label>
            <input
              id="studio-name"
              name="studio_name"
              type="text"
              required
              disabled={isPendingLocked || isSubmitting}
              readOnly={isVerified}
              aria-readonly={isVerified ? "true" : undefined}
              aria-invalid={Boolean(fieldErrors.studio_name?.[0])}
              aria-describedby={
                fieldErrors.studio_name?.[0] ? "studio-name-error" : undefined
              }
              value={studioName}
              onChange={(event) => setStudioName(event.target.value)}
              placeholder="Contoh: Garuda Indie Studio"
              className={`min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default px-3.5 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:bg-subtle disabled:text-ink-muted ${
                isVerified ? "bg-subtle" : "bg-surface"
              }`}
            />
            {fieldErrors.studio_name?.[0] ? (
              <p id="studio-name-error" className="text-sm text-state-danger">
                {fieldErrors.studio_name[0]}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="studio-country"
              className="flex items-center gap-1.5 text-sm font-medium text-ink"
            >
              <span>Negara</span>
              {isVerified ? (
                <Lock className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              ) : null}
            </label>
            <input
              id="studio-country"
              name="country"
              type="text"
              required
              disabled={isPendingLocked || isSubmitting}
              readOnly={isVerified}
              aria-readonly={isVerified ? "true" : undefined}
              aria-invalid={Boolean(fieldErrors.country?.[0])}
              aria-describedby={
                fieldErrors.country?.[0] ? "studio-country-error" : undefined
              }
              value={country}
              onChange={(event) => setCountry(event.target.value)}
              placeholder="Contoh: Indonesia"
              className={`min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default px-3.5 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:bg-subtle disabled:text-ink-muted ${
                isVerified ? "bg-subtle" : "bg-surface"
              }`}
            />
            {fieldErrors.country?.[0] ? (
              <p id="studio-country-error" className="text-sm text-state-danger">
                {fieldErrors.country[0]}
              </p>
            ) : null}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="studio-contact-email"
              className="block text-sm font-medium text-ink"
            >
              Email Kontak Studio
            </label>
            <input
              id="studio-contact-email"
              name="contact_email"
              type="email"
              required
              disabled={isPendingLocked || isSubmitting}
              aria-invalid={Boolean(fieldErrors.contact_email?.[0])}
              aria-describedby={
                fieldErrors.contact_email?.[0]
                  ? "studio-contact-email-error"
                  : undefined
              }
              value={contactEmail}
              onChange={(event) => setContactEmail(event.target.value)}
              placeholder="team@studio.id"
              className="min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3.5 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:bg-subtle disabled:text-ink-muted"
            />
            {fieldErrors.contact_email?.[0] ? (
              <p
                id="studio-contact-email-error"
                className="text-sm text-state-danger"
              >
                {fieldErrors.contact_email[0]}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="studio-contact-phone"
              className="block text-sm font-medium text-ink"
            >
              Telepon Kontak (Opsional)
            </label>
            <input
              id="studio-contact-phone"
              name="contact_phone"
              type="text"
              disabled={isPendingLocked || isSubmitting}
              aria-invalid={Boolean(fieldErrors.contact_phone?.[0])}
              aria-describedby={
                fieldErrors.contact_phone?.[0]
                  ? "studio-contact-phone-error"
                  : undefined
              }
              value={contactPhone}
              onChange={(event) => setContactPhone(event.target.value)}
              placeholder="+62-812-xxxx-xxxx"
              className="min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3.5 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:bg-subtle disabled:text-ink-muted"
            />
            {fieldErrors.contact_phone?.[0] ? (
              <p
                id="studio-contact-phone-error"
                className="text-sm text-state-danger"
              >
                {fieldErrors.contact_phone[0]}
              </p>
            ) : null}
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="studio-website-url"
            className="block text-sm font-medium text-ink"
          >
            Website Studio (Opsional)
          </label>
          <input
            id="studio-website-url"
            name="website_url"
            type="url"
            disabled={isPendingLocked || isSubmitting}
            aria-invalid={Boolean(fieldErrors.website_url?.[0])}
            aria-describedby={
              fieldErrors.website_url?.[0]
                ? "studio-website-url-error"
                : undefined
            }
            value={websiteUrl}
            onChange={(event) => setWebsiteUrl(event.target.value)}
            placeholder="https://studio.example.com"
            className="min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3.5 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:bg-subtle disabled:text-ink-muted"
          />
          {fieldErrors.website_url?.[0] ? (
            <p
              id="studio-website-url-error"
              className="text-sm text-state-danger"
            >
              {fieldErrors.website_url[0]}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="studio-supporting-note"
            className="block text-sm font-medium text-ink"
          >
            Catatan Dokumen Pendukung (Opsional)
          </label>
          <textarea
            id="studio-supporting-note"
            name="supporting_document_note"
            rows={4}
            disabled={isPendingLocked || isSubmitting}
            aria-invalid={Boolean(fieldErrors.supporting_document_note?.[0])}
            aria-describedby={
              fieldErrors.supporting_document_note?.[0]
                ? "studio-supporting-note-error"
                : undefined
            }
            value={supportingNote}
            onChange={(event) => setSupportingNote(event.target.value)}
            placeholder="Tuliskan nomor NIB, tautan portofolio rilis, atau catatan verifikasi studio."
            className="w-full rounded-lg border border-border-default bg-surface p-3.5 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:bg-subtle disabled:text-ink-muted"
          />
          {fieldErrors.supporting_document_note?.[0] ? (
            <p
              id="studio-supporting-note-error"
              className="text-sm text-state-danger"
            >
              {fieldErrors.supporting_document_note[0]}
            </p>
          ) : null}
        </div>

        {!isPendingLocked ? (
          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-2 rounded-lg bg-brand-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              <span>
                {isVerified
                  ? "Simpan Kontak Studio"
                  : isRejected
                    ? "Ajukan Ulang Verifikasi"
                    : "Ajukan Profil Studio"}
              </span>
            </button>
          </div>
        ) : null}
      </form>
    </section>
  );
}
