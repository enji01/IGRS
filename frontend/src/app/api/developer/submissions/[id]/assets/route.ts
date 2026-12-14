import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import {
  noStoreJson,
  relayUpstreamJson,
  validateSameOriginMutation,
} from "@/lib/bff-security";
import { callLaravelMultipartApi } from "@/lib/laravel-client";
import {
  ASSET_RULES,
  rewriteAssetStreamUrl,
  validateAssetFileInput,
  type AssetType,
  type GameAssetItem,
} from "@/lib/validators/submission";

const MAX_MULTIPART_CONTENT_LENGTH = 52 * 1024 * 1024;

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const originError = validateSameOriginMutation(request);
  if (originError) {
    return originError;
  }

  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return noStoreJson(
      { message: "Invalid submission identifier.", code: "INVALID_PARAMETER" },
      400,
    );
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token) {
    return noStoreJson(
      { message: "Unauthenticated.", code: "UNAUTHENTICATED" },
      401,
    );
  }

  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("multipart/form-data")) {
    return noStoreJson(
      {
        message: "Content-Type must be multipart/form-data.",
        code: "INVALID_CONTENT_TYPE",
      },
      415,
    );
  }

  const rawLength = request.headers.get("content-length");
  if (rawLength !== null) {
    const trimmedLen = rawLength.trim();
    if (!/^\d+$/.test(trimmedLen)) {
      return noStoreJson(
        { message: "Header Content-Length tidak valid.", code: "INVALID_HEADER" },
        400,
      );
    }
    if (Number(trimmedLen) > MAX_MULTIPART_CONTENT_LENGTH) {
      return noStoreJson(
        {
          message: "Ukuran permintaan unggahan melebihi batas maksimal 50 MB.",
          code: "PAYLOAD_TOO_LARGE",
        },
        413,
      );
    }
  }

  let incomingForm: FormData;
  try {
    incomingForm = await request.formData();
  } catch {
    return noStoreJson(
      {
        message: "Data unggahan multipart tidak valid atau terpotong.",
        code: "INVALID_MULTIPART",
      },
      400,
    );
  }

  const rawAssetType = incomingForm.get("asset_type");
  const assetType = typeof rawAssetType === "string" ? rawAssetType.trim() : "";
  if (!(assetType in ASSET_RULES)) {
    return noStoreJson(
      {
        message: "Validation failed.",
        errors: { asset_type: ["Tipe aset tidak valid."] },
      },
      422,
    );
  }

  const fileEntry = incomingForm.get("file");
  if (!(fileEntry instanceof File)) {
    return noStoreJson(
      {
        message: "Validation failed.",
        errors: { file: ["Berkas unggahan wajib disertakan."] },
      },
      422,
    );
  }

  const fileCheck = validateAssetFileInput(assetType as AssetType, fileEntry);
  if (!fileCheck.ok) {
    return noStoreJson(
      {
        message: fileCheck.message,
        errors: { file: [fileCheck.message] },
      },
      422,
    );
  }

  const cleanForm = new FormData();
  cleanForm.append("asset_type", assetType);
  cleanForm.append("file", fileEntry, fileEntry.name || "asset");

  const rawSortOrder = incomingForm.get("sort_order");
  if (typeof rawSortOrder === "string" && rawSortOrder.trim() !== "") {
    const parsedSort = Number(rawSortOrder.trim());
    if (!Number.isInteger(parsedSort) || parsedSort < 0 || parsedSort > 100) {
      return noStoreJson(
        {
          message: "Validation failed.",
          errors: { sort_order: ["Urutan tampilan harus bernilai 0 sampai 100."] },
        },
        422,
      );
    }
    cleanForm.append("sort_order", String(parsedSort));
  }

  const upstream = await callLaravelMultipartApi<{
    message?: string;
    code?: string;
    data?: GameAssetItem;
  }>(`/api/v1/developer/submissions/${id}/assets`, {
    token,
    body: cleanForm,
  });

  const payload =
    upstream.ok && upstream.data?.data
      ? {
          ...upstream.data,
          data: rewriteAssetStreamUrl(upstream.data.data),
        }
      : upstream.data;

  return relayUpstreamJson(
    request,
    { ...upstream, data: payload },
    { clearCookieOnAuthError: "session_only" },
  );
}
