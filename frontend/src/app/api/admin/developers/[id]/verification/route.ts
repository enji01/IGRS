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
import { verifyDeveloperSchema } from "@/lib/validators/developer";

export async function PATCH(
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
      {
        message: "Parameter id profil developer tidak valid.",
        code: "INVALID_PARAMETER",
      },
      400,
    );
  }

  const validated = await validateMutationPayload(request, verifyDeveloperSchema);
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

  const body =
    validated.data.verification_status === "rejected"
      ? {
          verification_status: "rejected",
          rejection_reason: (validated.data.rejection_reason ?? "").trim(),
        }
      : { verification_status: "verified" };

  const upstream = await callLaravelApi(
    `/api/v1/admin/developers/${id}/verification`,
    {
      method: "PATCH",
      token,
      body,
    },
  );

  return relayUpstreamJson(request, upstream, {
    clearCookieOnAuthError: "session_only",
  });
}
