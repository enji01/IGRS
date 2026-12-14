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
  createGameVersionSchema,
  rewriteSubmissionAssetUrls,
  type SubmissionDetail,
} from "@/lib/validators/submission";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return noStoreJson(
      { message: "ID game tidak valid.", code: "INVALID_GAME_ID" },
      400,
    );
  }

  const validated = await validateMutationPayload(
    request,
    createGameVersionSchema,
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
  }>(`/api/v1/developer/games/${id}/versions`, {
    method: "POST",
    token,
    body: validated.data,
  });

  if (upstream.ok && upstream.data?.data) {
    return noStoreJson(
      {
        ...upstream.data,
        data: rewriteSubmissionAssetUrls(upstream.data.data),
      },
      upstream.status,
    );
  }

  return relayUpstreamJson(request, upstream, {
    clearCookieOnAuthError: "session_only",
  });
}
