"use client";

import { ArrowRight } from "lucide-react";
import { useState, type ChangeEvent } from "react";
import { AssetCategoryCard } from "@/components/developer/submission/AssetCategoryCard";
import { FormAlert } from "@/components/ui/FormAlert";
import { parseBffError } from "@/lib/bff-error";
import {
  validateAssetFileInput,
  type AssetType,
  type GameAssetItem,
} from "@/lib/validators/submission";

const ORDERED_ASSET_TYPES: AssetType[] = [
  "cover",
  "screenshot",
  "gameplay_video",
  "story_video",
  "trailer",
  "document",
  "audio",
];

interface WizardStepAssetsProps {
  submissionId: number;
  assets: GameAssetItem[];
  isReadOnly: boolean;
  onAssetAdded: (asset: GameAssetItem) => void;
  onAssetRemoved: (assetId: number) => void;
  onGoNextStep: () => void;
  onLocked: (message: string) => void;
}

export function WizardStepAssets({
  submissionId,
  assets,
  isReadOnly,
  onAssetAdded,
  onAssetRemoved,
  onGoNextStep,
  onLocked,
}: WizardStepAssetsProps) {
  const [uploadingType, setUploadingType] = useState<AssetType | null>(null);
  const [deletingAssetId, setDeletingAssetId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isBusy = uploadingType !== null || deletingAssetId !== null;

  async function handleFileSelect(
    assetType: AssetType,
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || isBusy || isReadOnly) return;

    setErrorMsg(null);
    const check = validateAssetFileInput(assetType, file);
    if (!check.ok) {
      setErrorMsg(check.message);
      return;
    }

    const formData = new FormData();
    formData.append("asset_type", assetType);
    formData.append("file", file);
    formData.append(
      "sort_order",
      String(assets.filter((a) => a.asset_type === assetType).length),
    );

    setUploadingType(assetType);
    try {
      const response = await fetch(
        `/api/developer/submissions/${submissionId}/assets`,
        { method: "POST", body: formData },
      );

      if (!response.ok) {
        const parsed = await parseBffError(response);
        if (response.status === 409 && parsed.code === "SUBMISSION_LOCKED") {
          onLocked(parsed.message);
          return;
        }
        setErrorMsg(parsed.fieldErrors.file?.[0] ?? parsed.message);
        return;
      }

      const json = (await response.json()) as { data?: GameAssetItem };
      if (json.data) {
        onAssetAdded(json.data);
      }
    } catch {
      setErrorMsg("Gagal mengunggah berkas ke server.");
    } finally {
      setUploadingType(null);
    }
  }

  async function handleDeleteAsset(assetId: number) {
    if (isBusy || isReadOnly) return;
    setErrorMsg(null);
    setDeletingAssetId(assetId);

    try {
      const response = await fetch(
        `/api/developer/submissions/${submissionId}/assets/${assetId}`,
        { method: "DELETE" },
      );

      if (!response.ok) {
        const parsed = await parseBffError(response);
        if (response.status === 409 && parsed.code === "SUBMISSION_LOCKED") {
          onLocked(parsed.message);
          return;
        }
        setErrorMsg(parsed.message);
        return;
      }

      onAssetRemoved(assetId);
    } catch {
      setErrorMsg("Gagal menghapus berkas aset.");
    } finally {
      setDeletingAssetId(null);
    }
  }

  return (
    <div className="space-y-5 rounded-xl border border-border-default bg-surface p-5 shadow-xs sm:p-6">
      {errorMsg ? <FormAlert variant="danger" message={errorMsg} /> : null}

      <div className="space-y-4">
        {ORDERED_ASSET_TYPES.map((type) => (
          <AssetCategoryCard
            key={type}
            assetType={type}
            groupAssets={assets.filter((a) => a.asset_type === type)}
            isReadOnly={isReadOnly}
            isBusy={isBusy}
            isUploadingThisType={uploadingType === type}
            deletingAssetId={deletingAssetId}
            onFileSelect={(t, e) => void handleFileSelect(t, e)}
            onDeleteAsset={(id) => void handleDeleteAsset(id)}
          />
        ))}
      </div>

      <div className="flex justify-end pt-2">
        <button
          type="button"
          onClick={onGoNextStep}
          className="inline-flex min-h-11 sm:min-h-10 items-center gap-2 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        >
          <span>Lanjut ke Deklarasi &amp; Submit</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
