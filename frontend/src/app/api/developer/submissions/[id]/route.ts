import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import {
  noStoreJson,
  relayUpstreamJson,
  validateMutationPayload,
  validateSameOriginMutation,
} from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";
import {
  rewriteSubmissionAssetUrls,
  updateDraftSubmissionSchema,
  type SubmissionDetail,
} from "@/lib/validators/submission";

function invalidIdResponse() {
  return noStoreJson(
    { message: "Invalid submission identifier.", code: "INVALID_PARAMETER" },
    400,
  );
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return invalidIdResponse();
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
  }>(`/api/v1/developer/submissions/${id}`, {
    method: "GET",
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

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return invalidIdResponse();
  }

  const validated = await validateMutationPayload(
    request,
    updateDraftSubmissionSchema,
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
  }>(`/api/v1/developer/submissions/${id}`, {
    method: "PATCH",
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

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const originError = validateSameOriginMutation(request);
  if (originError) {
    return originError;
  }

  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return invalidIdResponse();
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;

  if (!token) {
    return noStoreJson(
      { message: "Unauthenticated.", code: "UNAUTHENTICATED" },
      401,
    );
  }

  const upstream = await callLaravelApi(`/api/v1/developer/submissions/${id}`, {
    method: "DELETE",
    token,
  });

  return relayUpstreamJson(request, upstream, {
    clearCookieOnAuthError: "session_only",
  });
}
