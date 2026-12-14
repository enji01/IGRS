import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import { noStoreJson, relayUpstreamJson } from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";
import type { SubmissionTrackerData } from "@/lib/validators/notification";
import { rewriteSubmissionAssetUrls } from "@/lib/validators/submission";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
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

  const upstream = await callLaravelApi<{
    message?: string;
    code?: string;
    data?: SubmissionTrackerData;
  }>(`/api/v1/developer/submissions/${id}/tracker`, {
    method: "GET",
    token,
  });

  const payload =
    upstream.ok && upstream.data?.data?.submission
      ? {
          ...upstream.data,
          data: {
            ...upstream.data.data,
            submission: rewriteSubmissionAssetUrls(upstream.data.data.submission),
          },
        }
      : upstream.data;

  return relayUpstreamJson(
    request,
    { ...upstream, data: payload },
    { clearCookieOnAuthError: "session_only" },
  );
}
