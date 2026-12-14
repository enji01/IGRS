"use client";

import { ArrowRight, Loader2, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { WizardTaxonomyFieldset } from "@/components/developer/submission/WizardTaxonomyFieldset";
import { FormAlert } from "@/components/ui/FormAlert";
import { parseBffError } from "@/lib/bff-error";
import {
  createDraftGameSchema,
  updateDraftSubmissionSchema,
  type GameMode,
  type SubmissionDetail,
  type TaxonomiesData,
} from "@/lib/validators/submission";

interface WizardStepMetadataProps {
  mode: "create" | "edit";
  taxonomies: TaxonomiesData;
  submission?: SubmissionDetail;
  isReadOnly?: boolean;
  onUpdated?: (updated: SubmissionDetail, goNextStep: boolean) => void;
  onLocked?: (message: string) => void;
}

export function WizardStepMetadata({
  mode,
  taxonomies,
  submission,
  isReadOnly = false,
  onUpdated,
  onLocked,
}: WizardStepMetadataProps) {
  const router = useRouter();
  const game = submission?.game_version?.game;
  const version = submission?.game_version;

  const [title, setTitle] = useState(game?.title ?? "");
  const [description, setDescription] = useState(game?.description ?? "");
  const [publisherName, setPublisherName] = useState(game?.publisher_name ?? "");
  const [gameMode, setGameMode] = useState<GameMode>(
    game?.game_mode ?? "single_player",
  );
  const [primaryLanguage, setPrimaryLanguage] = useState(
    game?.primary_language ?? "Indonesian",
  );
  const [genreIds, setGenreIds] = useState<number[]>(
    (game?.genres ?? []).map((g) => g.id),
  );
  const [platformIds, setPlatformIds] = useState<number[]>(
    (game?.platforms ?? []).map((p) => p.id),
  );
  const [versionNumber, setVersionNumber] = useState(
    version?.version_number ?? "1.0.0",
  );
  const [changelog, setChangelog] = useState(version?.changelog ?? "");

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const isTitleLocked =
    mode === "edit" &&
    (Boolean(game?.official_age_category) ||
      game?.release_status === "released" ||
      (version?.update_type != null &&
        version.update_type !== "initial_release"));

  function toggleId(list: number[], id: number): number[] {
    return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  }

  async function submitForm(goNextStep: boolean) {
    if (isSaving || isReadOnly) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setFieldErrors({});

    const rawPayload = {
      title,
      description,
      publisher_name: publisherName,
      game_mode: gameMode,
      primary_language: primaryLanguage,
      genre_ids: genreIds,
      platform_ids: platformIds,
      version_number: versionNumber,
      changelog,
    };

    const schema =
      mode === "create" ? createDraftGameSchema : updateDraftSubmissionSchema;
    const parsed = schema.safeParse(rawPayload);
    if (!parsed.success) {
      setFieldErrors(parsed.error.flatten().fieldErrors);
      setErrorMsg("Periksa kembali kolom metadata yang ditandai.");
      return;
    }

    setIsSaving(true);
    try {
      const endpoint =
        mode === "create"
          ? "/api/developer/games"
          : `/api/developer/submissions/${submission?.id}`;
      const method = mode === "create" ? "POST" : "PATCH";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      if (!response.ok) {
        const bffErr = await parseBffError(response);
        if (response.status === 409 && bffErr.code === "SUBMISSION_LOCKED") {
          onLocked?.(bffErr.message);
          return;
        }
        if (
          response.status === 409 &&
          bffErr.code === "PUBLISHED_GAME_TITLE_LOCKED"
        ) {
          setFieldErrors({ title: [bffErr.message] });
          setErrorMsg(bffErr.message);
          return;
        }
        setFieldErrors(bffErr.fieldErrors);
        setErrorMsg(bffErr.message);
        return;
      }

      const json = (await response.json()) as { data?: SubmissionDetail };
      if (!json.data) {
        setErrorMsg("Respons server tidak lengkap.");
        return;
      }

      if (mode === "create") {
        router.push(`/developer/submissions/${json.data.id}/edit?step=2`);
        return;
      }

      setSuccessMsg("Metadata draft berhasil diperbarui.");
      onUpdated?.(json.data, goNextStep);
    } catch {
      setErrorMsg("Gagal terhubung ke server saat menyimpan metadata.");
    } finally {
      setIsSaving(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitForm(mode === "create");
  }

  const inputDisabled = isReadOnly || isSaving;

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-5 rounded-xl border border-border-default bg-surface p-5 shadow-xs sm:p-6"
    >
      {errorMsg ? <FormAlert variant="danger" message={errorMsg} /> : null}
      {successMsg ? <FormAlert variant="success" message={successMsg} /> : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label
            htmlFor="meta-title"
            className="mb-1.5 block text-sm font-semibold text-ink"
          >
            Judul Game *
          </label>
          <input
            id="meta-title"
            type="text"
            value={title}
            readOnly={isTitleLocked}
            disabled={inputDisabled}
            aria-invalid={Boolean(fieldErrors.title?.[0])}
            onChange={(e) => {
              if (!isTitleLocked) {
                setTitle(e.target.value);
              }
            }}
            className="min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary read-only:bg-subtle disabled:bg-subtle"
          />
          {isTitleLocked ? (
            <p className="mt-1 text-xs text-ink-muted">
              Judul game dikunci setelah versi terbit atau berstatus Released agar tautan katalog publik tidak putus (RULE-03).
            </p>
          ) : null}
          {fieldErrors.title?.[0] ? (
            <p className="mt-1 text-xs text-state-danger">{fieldErrors.title[0]}</p>
          ) : null}
        </div>

        <div className="sm:col-span-2">
          <label
            htmlFor="meta-description"
            className="mb-1.5 block text-sm font-semibold text-ink"
          >
            Deskripsi Game (Min. 20 karakter) *
          </label>
          <textarea
            id="meta-description"
            rows={4}
            value={description}
            disabled={inputDisabled}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-border-default bg-surface p-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:bg-subtle"
          />
          {fieldErrors.description?.[0] ? (
            <p className="mt-1 text-xs text-state-danger">
              {fieldErrors.description[0]}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="meta-publisher"
            className="mb-1.5 block text-sm font-semibold text-ink"
          >
            Nama Penerbit (Opsional)
          </label>
          <input
            id="meta-publisher"
            type="text"
            value={publisherName}
            disabled={inputDisabled}
            onChange={(e) => setPublisherName(e.target.value)}
            className="min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:bg-subtle"
          />
          {fieldErrors.publisher_name?.[0] ? (
            <p className="mt-1 text-xs text-state-danger">
              {fieldErrors.publisher_name[0]}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="meta-language"
            className="mb-1.5 block text-sm font-semibold text-ink"
          >
            Bahasa Utama *
          </label>
          <input
            id="meta-language"
            type="text"
            value={primaryLanguage}
            disabled={inputDisabled}
            onChange={(e) => setPrimaryLanguage(e.target.value)}
            className="min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:bg-subtle"
          />
          {fieldErrors.primary_language?.[0] ? (
            <p className="mt-1 text-xs text-state-danger">
              {fieldErrors.primary_language[0]}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="meta-game-mode"
            className="mb-1.5 block text-sm font-semibold text-ink"
          >
            Mode Permainan *
          </label>
          <select
            id="meta-game-mode"
            value={gameMode}
            disabled={inputDisabled}
            onChange={(e) => setGameMode(e.target.value as GameMode)}
            className="min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:bg-subtle"
          >
            <option value="single_player">Single Player</option>
            <option value="multiplayer">Multiplayer</option>
            <option value="both">Single Player &amp; Multiplayer</option>
          </select>
          {fieldErrors.game_mode?.[0] ? (
            <p className="mt-1 text-xs text-state-danger">
              {fieldErrors.game_mode[0]}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="meta-version"
            className="mb-1.5 block text-sm font-semibold text-ink"
          >
            {version?.update_type && version.update_type !== "initial_release"
              ? "Nomor Versi *"
              : "Nomor Versi Awal *"}
          </label>
          <input
            id="meta-version"
            type="text"
            value={versionNumber}
            disabled={inputDisabled}
            onChange={(e) => setVersionNumber(e.target.value)}
            className="min-h-11 sm:min-h-10 w-full rounded-lg border border-border-default bg-surface px-3 font-mono text-sm tabular-nums text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:bg-subtle"
          />
          {fieldErrors.version_number?.[0] ? (
            <p className="mt-1 text-xs text-state-danger">
              {fieldErrors.version_number[0]}
            </p>
          ) : null}
        </div>

        <WizardTaxonomyFieldset
          taxonomies={taxonomies}
          genreIds={genreIds}
          platformIds={platformIds}
          changelog={changelog}
          disabled={inputDisabled}
          fieldErrors={fieldErrors}
          onToggleGenre={(id) => setGenreIds((prev) => toggleId(prev, id))}
          onTogglePlatform={(id) =>
            setPlatformIds((prev) => toggleId(prev, id))
          }
          onChangelogChange={setChangelog}
        />
      </div>

      {!isReadOnly ? (
        <div className="flex flex-wrap justify-end gap-3 pt-2">
          {mode === "edit" ? (
            <>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex min-h-11 sm:min-h-10 items-center gap-2 rounded-lg border border-border-default bg-surface px-4 text-sm font-semibold text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-50"
              >
                {isSaving ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="h-4 w-4" aria-hidden="true" />
                )}
                <span>Simpan Draft</span>
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void submitForm(true)}
                className="inline-flex min-h-11 sm:min-h-10 items-center gap-2 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-50"
              >
                <span>Simpan &amp; Lanjut ke Upload Aset</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </>
          ) : (
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex min-h-11 sm:min-h-10 items-center gap-2 rounded-lg bg-brand-primary px-5 text-sm font-semibold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-50"
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              <span>Simpan &amp; Lanjut ke Upload Aset</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      ) : null}
    </form>
  );
}
