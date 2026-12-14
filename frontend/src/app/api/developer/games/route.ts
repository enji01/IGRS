import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import {
  noStoreJson,
  relayUpstreamJson,
  validateMutationPayload,
} from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";
import {
  createDraftGameSchema,
  rewriteSubmissionAssetUrls,
  SUBMISSION_STATUS_VALUES,
  type SubmissionDetail,
  type SubmissionStatus,
} from "@/lib/validators/submission";

export async function GET(request: NextRequest) {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;

  if (!token) {
    return noStoreJson(
      { message: "Unauthenticated.", code: "UNAUTHENTICATED" },
      401,
    );
  }

  const searchParams = request.nextUrl.searchParams;
  const query = new URLSearchParams();

  const rawStatus = searchParams.get("status")?.trim();
  if (rawStatus && rawStatus !== "all") {
    if (!SUBMISSION_STATUS_VALUES.includes(rawStatus as SubmissionStatus)) {
      return noStoreJson(
        {
          message: "Validation failed.",
          errors: { status: ["Filter status pengajuan tidak valid."] },
        },
        422,
      );
    }
    query.set("status", rawStatus);
  }

  const rawPage = searchParams.get("page")?.trim();
  if (rawPage && /^\d+$/.test(rawPage) && Number(rawPage) > 0) {
    query.set("page", rawPage);
  }

  const rawPerPage = searchParams.get("per_page")?.trim();
  if (rawPerPage && /^\d+$/.test(rawPerPage)) {
    const perPage = Number(rawPerPage);
    if (perPage >= 1 && perPage <= 100) {
      query.set("per_page", String(perPage));
    }
  }

  const suffix = query.toString() ? `?${query.toString()}` : "";
  const upstream = await callLaravelApi(`/api/v1/developer/games${suffix}`, {
    method: "GET",
    token,
  });

  return relayUpstreamJson(request, upstream, {
    clearCookieOnAuthError: "session_only",
  });
}

export async function POST(request: NextRequest) {
  const validated = await validateMutationPayload(
    request,
    createDraftGameSchema,
  );
  if (!validated.ok) {
    return validated.response;
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;

  if (!token) {
    return noStoreJson(
      { message: "Unauthenticated.", code: "UNAUTHENTICATED" },
      401,
    );
  }

  const upstream = await callLaravelApi<{
    message?: string;
    code?: string;
    data?: SubmissionDetail;
  }>("/api/v1/developer/games", {
    method: "POST",
    token,
    body: validated.data,
  });

  const payload =
    upstream.ok && upstream.data?.data
      ? {
          ...upstream.data,
          data: rewriteSubmissionAssetUrls(upstream.data.data),
        }
      : upstream.data;

  return relayUpstreamJson(
    request,
    { ...upstream, data: payload },
    { clearCookieOnAuthError: "session_only" },
  );
}
