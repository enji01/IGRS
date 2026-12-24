import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import {
  noStoreJson,
  parseJsonBody,
  relayUpstreamJson,
  validateSameOriginMutation,
} from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";
import {
  parsePositiveIntId,
  sanitizeContentFeedbackItem,
  updateContentFeedbackStatusSchema,
} from "@/lib/validators/community-feedback";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const originError = validateSameOriginMutation(request);
  if (originError) {
    return originError;
  }

  const { id: rawId } = await context.params;
  const feedbackId = parsePositiveIntId(rawId);
  if (feedbackId === null) {
    return noStoreJson(
      {
        message: "ID masukan konten tidak valid.",
        code: "INVALID_FEEDBACK_ID",
      },
      400,
    );
  }

  const bodyResult = await parseJsonBody(request);
  if (!bodyResult.ok) {
    return bodyResult.response;
  }

  const parsed = updateContentFeedbackStatusSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return noStoreJson(
      {
        message: "Validation failed.",
        errors: parsed.error.flatten().fieldErrors,
      },
      422,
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
    data?: unknown;
  }>(`/api/v1/evaluator/content-feedbacks/${feedbackId}`, {
    method: "PATCH",
    token,
    body: parsed.data,
  });

  if (!upstream.ok) {
    return relayUpstreamJson(request, upstream, {
      clearCookieOnAuthError: "session_only",
    });
  }

  return noStoreJson(
    {
      message: upstream.data?.message ?? "Content feedback status updated.",
      data: sanitizeContentFeedbackItem(upstream.data?.data),
    },
    200,
  );
}
