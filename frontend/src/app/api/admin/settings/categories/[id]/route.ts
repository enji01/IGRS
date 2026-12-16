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
import { updateCategorySettingSchema } from "@/lib/validators/admin-governance";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const sameOriginError = validateSameOriginMutation(request);
  if (sameOriginError) {
    return sameOriginError;
  }

  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return noStoreJson(
      { message: "Invalid category identifier.", code: "INVALID_PARAMETER" },
      400,
    );
  }

  const validated = await validateMutationPayload(
    request,
    updateCategorySettingSchema,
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

  const upstream = await callLaravelApi(
    `/api/v1/admin/settings/categories/${id}`,
    {
      method: "PATCH",
      token,
      body: validated.data,
    },
  );

  return relayUpstreamJson(request, upstream, {
    clearCookieOnAuthError: "session_only",
  });
}
