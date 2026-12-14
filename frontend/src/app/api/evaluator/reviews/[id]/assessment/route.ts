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
  saveAssessmentSchema,
  type EvaluationItem,
} from "@/lib/validators/evaluator";

export async function PUT(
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

  const validated = await validateMutationPayload(request, saveAssessmentSchema);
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
    data?: EvaluationItem;
  }>(`/api/v1/evaluator/reviews/${id}/assessment`, {
    method: "PUT",
    token,
    body: validated.data,
  });

  return relayUpstreamJson(request, upstream, {
    clearCookieOnAuthError: "session_only",
  });
}
