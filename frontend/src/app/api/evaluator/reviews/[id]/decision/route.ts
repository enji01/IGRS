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
  storeDecisionSchema,
  type EvaluationItem,
  type EvaluatorSubmissionDetail,
  type RatingDecisionItem,
} from "@/lib/validators/evaluator";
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

  const validated = await validateMutationPayload(request, storeDecisionSchema);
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
    data?: {
      submission: EvaluatorSubmissionDetail;
      evaluation: EvaluationItem;
      decision: RatingDecisionItem;
    };
  }>(`/api/v1/evaluator/reviews/${id}/decision`, {
    method: "POST",
    token,
    body: validated.data,
  });

  const payload =
    upstream.ok && upstream.data?.data
      ? {
          ...upstream.data,
          data: {
            ...upstream.data.data,
            submission: rewriteSubmissionAssetUrls(
              upstream.data.data.submission,
            ),
          },
        }
      : upstream.data;

  return relayUpstreamJson(
    request,
    { ...upstream, data: payload },
    { clearCookieOnAuthError: "session_only" },
  );
}
