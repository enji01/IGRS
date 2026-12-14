import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import {
  noStoreJson,
  relayUpstreamJson,
  validateSameOriginMutation,
} from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";
import type { EvaluatorSubmissionDetail } from "@/lib/validators/evaluator";
import { rewriteSubmissionAssetUrls } from "@/lib/validators/submission";

export async function POST(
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

  const originError = validateSameOriginMutation(request);
  if (originError) {
    return originError;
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
    data?: EvaluatorSubmissionDetail;
  }>(`/api/v1/evaluator/reviews/${id}/start`, {
    method: "POST",
    token,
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
