"use client";

import {
  CheckCircle2,
  Loader2,
  Lock,
  Plus,
  Sliders,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { FormAlert } from "@/components/ui/FormAlert";
import {
  extractBffFieldError,
  isAdminAuthInvalidCode,
} from "@/lib/admin-client-error";
import { parseBffError } from "@/lib/bff-error";
import type {
  AdminSettingsData,
  ClassificationSettingCategory,
  ClassificationSettingIndicator,
} from "@/lib/validators/admin-governance";

interface AdminSettingsPanelProps {
  initialSettings: AdminSettingsData;
}

const SETTINGS_ERROR_KEYS = [
  "code",
  "name",
  "description",
  "is_active",
  "default_min_age_category_id",
] as const;

export function AdminSettingsPanel({
  initialSettings,
}: AdminSettingsPanelProps) {
  const router = useRouter();
  const feedbackRef = useRef<HTMLDivElement | null>(null);
  const [categories, setCategories] = useState<ClassificationSettingCategory[]>(
    initialSettings.categories,
  );
  const [indicators, setIndicators] = useState<ClassificationSettingIndicator[]>(
    initialSettings.indicators,
  );

  const [categoryDrafts, setCategoryDrafts] = useState<
    Record<number, { name: string; description: string }>
  >(() => {
    const map: Record<number, { name: string; description: string }> = {};
    for (const c of initialSettings.categories) {
      map[c.id] = { name: c.name, description: c.description };
    }
    return map;
  });

  const [indicatorDrafts, setIndicatorDrafts] = useState<
    Record<
      number,
      {
        name: string;
        description: string;
        default_min_age_category_id: string;
      }
    >
  >(() => {
    const map: Record<
      number,
      {
        name: string;
        description: string;
        default_min_age_category_id: string;
      }
    > = {};
    for (const ind of initialSettings.indicators) {
      map[ind.id] = {
        name: ind.name,
        description: ind.description,
        default_min_age_category_id: ind.default_min_age_category?.id
          ? String(ind.default_min_age_category.id)
          : "",
      };
    }
    return map;
  });

  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newDefaultCategoryId, setNewDefaultCategoryId] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    variant: "success" | "danger";
    message: string;
    isSessionExpired?: boolean;
  } | null>(null);

  async function handleSaveCategory(category: ClassificationSettingCategory) {
    const draft = categoryDrafts[category.id] ?? {
      name: category.name,
      description: category.description,
    };

    setBusyKey(`cat-${category.id}`);
    setFeedback(null);

    try {
      const res = await fetch(`/api/admin/settings/categories/${category.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: draft.name,
          description: draft.description,
        }),
      });

      if (!res.ok) {
        const parsed = await parseBffError(res);
        setFeedback({
          variant: "danger",
          message: extractBffFieldError(parsed, SETTINGS_ERROR_KEYS),
          isSessionExpired: isAdminAuthInvalidCode(res.status, parsed.code),
        });
        feedbackRef.current?.focus();
        return;
      }

      const payload = (await res.json()) as {
        data?: ClassificationSettingCategory;
      };
      if (payload.data) {
        setCategories((prev) =>
          prev.map((c) => (c.id === category.id ? payload.data! : c)),
        );
      }
      setFeedback({
        variant: "success",
        message: `Metadata kategori ${category.code} berhasil disimpan.`,
      });
      router.refresh();
    } catch {
      setFeedback({
        variant: "danger",
        message: "Koneksi gagal saat menyimpan kategori.",
      });
    } finally {
      setBusyKey(null);
      feedbackRef.current?.focus();
    }
  }

  async function handleCreateIndicator(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusyKey("create-indicator");
    setFeedback(null);

    const payloadBody: Record<string, unknown> = {
      code: newCode.trim(),
      name: newName.trim(),
      description: newDescription.trim(),
      is_active: true,
    };
    if (newDefaultCategoryId) {
      payloadBody.default_min_age_category_id = Number(newDefaultCategoryId);
    }

    try {
      const res = await fetch("/api/admin/settings/indicators", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadBody),
      });

      if (!res.ok) {
        const parsed = await parseBffError(res);
        setFeedback({
          variant: "danger",
          message: extractBffFieldError(parsed, SETTINGS_ERROR_KEYS),
          isSessionExpired: isAdminAuthInvalidCode(res.status, parsed.code),
        });
        feedbackRef.current?.focus();
        return;
      }

      const payload = (await res.json()) as {
        data?: ClassificationSettingIndicator;
      };
      if (payload.data) {
        const created = payload.data;
        setIndicators((prev) => [...prev, created]);
        setIndicatorDrafts((prev) => ({
          ...prev,
          [created.id]: {
            name: created.name,
            description: created.description,
            default_min_age_category_id: created.default_min_age_category?.id
              ? String(created.default_min_age_category.id)
              : "",
          },
        }));
      }

      setNewCode("");
      setNewName("");
      setNewDescription("");
      setNewDefaultCategoryId("");
      setFeedback({
        variant: "success",
        message: "Indikator konten baru berhasil ditambahkan.",
      });
      router.refresh();
    } catch {
      setFeedback({
        variant: "danger",
        message: "Koneksi gagal saat menambahkan indikator.",
      });
    } finally {
      setBusyKey(null);
      feedbackRef.current?.focus();
    }
  }

  async function handleUpdateIndicator(
    indicator: ClassificationSettingIndicator,
    overrideActive?: boolean,
  ) {
    const draft = indicatorDrafts[indicator.id] ?? {
      name: indicator.name,
      description: indicator.description,
      default_min_age_category_id: indicator.default_min_age_category?.id
        ? String(indicator.default_min_age_category.id)
        : "",
    };

    const nextActive =
      typeof overrideActive === "boolean"
        ? overrideActive
        : indicator.is_active;

    setBusyKey(`ind-${indicator.id}`);
    setFeedback(null);

    const requestBody: Record<string, unknown> =
      typeof overrideActive === "boolean"
        ? { is_active: overrideActive }
        : {
            name: draft.name,
            description: draft.description,
            default_min_age_category_id: draft.default_min_age_category_id
              ? Number(draft.default_min_age_category_id)
              : null,
          };

    try {
      const res = await fetch(`/api/admin/settings/indicators/${indicator.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      });

      if (!res.ok) {
        const parsed = await parseBffError(res);
        setFeedback({
          variant: "danger",
          message: extractBffFieldError(parsed, SETTINGS_ERROR_KEYS),
          isSessionExpired: isAdminAuthInvalidCode(res.status, parsed.code),
        });
        feedbackRef.current?.focus();
        return;
      }

      const payload = (await res.json()) as {
        data?: ClassificationSettingIndicator;
      };
      if (payload.data) {
        const updated = payload.data;
        setIndicators((prev) =>
          prev.map((item) => (item.id === indicator.id ? updated : item)),
        );
      }

      setFeedback({
        variant: "success",
        message:
          typeof overrideActive === "boolean"
            ? `Indikator ${indicator.name} ${
                nextActive ? "diaktifkan" : "dinonaktifkan"
              }.`
            : `Indikator ${indicator.name} berhasil diperbarui.`,
      });
      router.refresh();
    } catch {
      setFeedback({
        variant: "danger",
        message: "Koneksi gagal saat menyimpan indikator.",
      });
    } finally {
      setBusyKey(null);
      feedbackRef.current?.focus();
    }
  }

  return (
    <section aria-labelledby="admin-settings-heading" className="space-y-8">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Sliders className="h-5 w-5 text-brand-primary" aria-hidden="true" />
          <h1
            id="admin-settings-heading"
            className="text-2xl font-bold tracking-tight text-ink sm:text-3xl"
          >
            Pengaturan Sistem IGRS
          </h1>
        </div>
        <p className="max-w-2xl text-sm leading-relaxed text-ink-secondary">
          Sesuaikan label deskripsi kategori usia (Permenkominfo No. 2/2024) dan
          kelola indikator muatan konten aktif.
        </p>
      </div>

      <FormAlert
        variant="info"
        title="RULE-02 Terkunci Permanen"
        message="Kode klasifikasi usia (SU, 3+, 7+, 13+, 15+, 18+), batas usia minimum, dan urutan standar tidak dapat diubah dari panel maupun API demi menjaga kepatuhan regulasi."
      >
        <div className="flex items-center gap-1.5 text-xs text-ink-secondary">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Hanya nama tampilan dan deskripsi pedoman yang dapat disunting.</span>
        </div>
      </FormAlert>

      <div
        ref={feedbackRef}
        tabIndex={-1}
        className="rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2"
      >
        {feedback ? (
          <FormAlert variant={feedback.variant} message={feedback.message}>
            {feedback.isSessionExpired ? (
              <Link
                href="/login?redirect=/admin/settings"
                className="inline-flex font-semibold underline hover:text-ink"
              >
                Masuk Ulang ke Akun Admin
              </Link>
            ) : null}
          </FormAlert>
        ) : null}
      </div>

      <div className="space-y-4">
        <h2 className="text-lg font-bold text-ink">
          Kategori Klasifikasi Usia (6 Kategori Resmi)
        </h2>
        <div className="grid gap-4 lg:grid-cols-2">
          {categories.map((category) => {
            const draft = categoryDrafts[category.id] ?? {
              name: category.name,
              description: category.description,
            };
            const isBusy = busyKey === `cat-${category.id}`;

            return (
              <article
                key={category.id}
                className="space-y-4 rounded-xl border border-border-default bg-surface p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-default pb-3">
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor={`cat-code-${category.id}`}
                      className="sr-only"
                    >
                      Kode Kategori ({category.code})
                    </label>
                    <input
                      id={`cat-code-${category.id}`}
                      type="text"
                      value={category.code}
                      readOnly
                      aria-label={`Kode Kategori (${category.code})`}
                      className="w-20 rounded-md border border-border-default bg-subtle px-2.5 py-1 text-center font-mono text-sm font-bold text-ink"
                    />
                    <span className="text-xs font-medium text-ink-muted tabular-nums">
                      Min. {category.min_age} Tahun • Urutan #{category.sort_order}
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <label
                      htmlFor={`cat-name-${category.id}`}
                      className="mb-1 block text-xs font-semibold text-ink-secondary"
                    >
                      Nama Tampilan Kategori ({category.code})
                    </label>
                    <input
                      id={`cat-name-${category.id}`}
                      type="text"
                      value={draft.name}
                      disabled={isBusy}
                      onChange={(e) =>
                        setCategoryDrafts((prev) => ({
                          ...prev,
                          [category.id]: { ...draft, name: e.target.value },
                        }))
                      }
                      className="h-10 w-full rounded-lg border border-border-default bg-surface px-3 text-sm text-ink focus:border-brand-primary focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`cat-desc-${category.id}`}
                      className="mb-1 block text-xs font-semibold text-ink-secondary"
                    >
                      Deskripsi Pedoman ({category.code})
                    </label>
                    <textarea
                      id={`cat-desc-${category.id}`}
                      rows={2}
                      value={draft.description}
                      disabled={isBusy}
                      onChange={(e) =>
                        setCategoryDrafts((prev) => ({
                          ...prev,
                          [category.id]: {
                            ...draft,
                            description: e.target.value,
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-border-default bg-surface p-3 text-sm text-ink focus:border-brand-primary focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleSaveCategory(category)}
                    className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-brand-primary px-4 text-xs font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-60"
                  >
                    {isBusy ? (
                      <Loader2
                        className="h-3.5 w-3.5 animate-spin"
                        aria-hidden="true"
                      />
                    ) : null}
                    <span>Simpan Kategori {category.code}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="text-lg font-bold text-ink">
          Indikator Muatan Konten
        </h2>

        <form
          onSubmit={handleCreateIndicator}
          className="space-y-4 rounded-xl border border-border-default bg-surface p-5 shadow-xs"
        >
          <h3 className="text-sm font-bold text-ink">
            Tambah Indikator Baru
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="new-indicator-code"
                className="mb-1 block text-xs font-semibold text-ink-secondary"
              >
                Kode Indikator Baru
              </label>
              <input
                id="new-indicator-code"
                type="text"
                required
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                placeholder="misal: loot_box"
                className="h-10 w-full rounded-lg border border-border-default bg-surface px-3 font-mono text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="new-indicator-name"
                className="mb-1 block text-xs font-semibold text-ink-secondary"
              >
                Nama Indikator Baru
              </label>
              <input
                id="new-indicator-name"
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="misal: Mekanik Gacha"
                className="h-10 w-full rounded-lg border border-border-default bg-surface px-3 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="new-indicator-desc"
                className="mb-1 block text-xs font-semibold text-ink-secondary"
              >
                Deskripsi Indikator Baru
              </label>
              <input
                id="new-indicator-desc"
                type="text"
                required
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Ringkasan kriteria konten"
                className="h-10 w-full rounded-lg border border-border-default bg-surface px-3 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="new-indicator-min-age"
                className="mb-1 block text-xs font-semibold text-ink-secondary"
              >
                Usia Minimum Default
              </label>
              <select
                id="new-indicator-min-age"
                value={newDefaultCategoryId}
                onChange={(e) => setNewDefaultCategoryId(e.target.value)}
                className="h-10 w-full rounded-lg border border-border-default bg-surface px-3 text-sm text-ink focus:border-brand-primary focus:outline-none"
              >
                <option value="">Tanpa Default</option>
                {categories.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busyKey === "create-indicator"}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-60"
            >
              {busyKey === "create-indicator" ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Tambah Indikator</span>
            </button>
          </div>
        </form>

        <div className="space-y-3">
          {indicators.map((indicator) => {
            const draft = indicatorDrafts[indicator.id] ?? {
              name: indicator.name,
              description: indicator.description,
              default_min_age_category_id: indicator.default_min_age_category?.id
                ? String(indicator.default_min_age_category.id)
                : "",
            };
            const isBusy = busyKey === `ind-${indicator.id}`;

            return (
              <article
                key={indicator.id}
                className="space-y-3 rounded-xl border border-border-default bg-surface p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-default pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-ink">
                      {indicator.code}
                    </span>
                    <span className="text-sm font-bold text-ink">
                      {indicator.name}
                    </span>
                    {indicator.is_active ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Aktif
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-subtle px-2.5 py-0.5 text-xs font-semibold text-ink-secondary">
                        Nonaktif
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    aria-label={
                      indicator.is_active
                        ? `Nonaktifkan ${indicator.name}`
                        : `Aktifkan ${indicator.name}`
                    }
                    disabled={isBusy}
                    onClick={() =>
                      void handleUpdateIndicator(
                        indicator,
                        !indicator.is_active,
                      )
                    }
                    className="inline-flex min-h-9 items-center rounded-lg border border-border-default bg-surface px-3 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-50"
                  >
                    {indicator.is_active ? "Nonaktifkan" : "Aktifkan"}
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor={`ind-name-${indicator.id}`}
                      className="mb-1 block text-xs font-semibold text-ink-secondary"
                    >
                      Nama Indikator
                    </label>
                    <input
                      id={`ind-name-${indicator.id}`}
                      type="text"
                      value={draft.name}
                      disabled={isBusy}
                      onChange={(e) =>
                        setIndicatorDrafts((prev) => ({
                          ...prev,
                          [indicator.id]: { ...draft, name: e.target.value },
                        }))
                      }
                      className="h-10 w-full rounded-lg border border-border-default bg-surface px-3 text-sm text-ink focus:border-brand-primary focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`ind-desc-${indicator.id}`}
                      className="mb-1 block text-xs font-semibold text-ink-secondary"
                    >
                      Deskripsi
                    </label>
                    <input
                      id={`ind-desc-${indicator.id}`}
                      type="text"
                      value={draft.description}
                      disabled={isBusy}
                      onChange={(e) =>
                        setIndicatorDrafts((prev) => ({
                          ...prev,
                          [indicator.id]: {
                            ...draft,
                            description: e.target.value,
                          },
                        }))
                      }
                      className="h-10 w-full rounded-lg border border-border-default bg-surface px-3 text-sm text-ink focus:border-brand-primary focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`ind-age-${indicator.id}`}
                      className="mb-1 block text-xs font-semibold text-ink-secondary"
                    >
                      Kategori Usia Default
                    </label>
                    <select
                      id={`ind-age-${indicator.id}`}
                      value={draft.default_min_age_category_id}
                      disabled={isBusy}
                      onChange={(e) =>
                        setIndicatorDrafts((prev) => ({
                          ...prev,
                          [indicator.id]: {
                            ...draft,
                            default_min_age_category_id: e.target.value,
                          },
                        }))
                      }
                      className="h-10 w-full rounded-lg border border-border-default bg-surface px-3 text-sm text-ink focus:border-brand-primary focus:outline-none"
                    >
                      <option value="">Tanpa Default</option>
                      {categories.map((c) => (
                        <option key={c.id} value={String(c.id)}>
                          {c.code} — {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleUpdateIndicator(indicator)}
                    className="inline-flex min-h-9 items-center justify-center rounded-lg border border-brand-primary bg-surface px-3.5 text-xs font-semibold text-brand-primary hover:bg-brand-subtle disabled:opacity-50"
                  >
                    Simpan Perubahan Indikator
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
