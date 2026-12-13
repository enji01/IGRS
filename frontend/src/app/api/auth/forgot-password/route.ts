import { NextRequest } from "next/server";
import { relayUpstreamJson, validateMutationPayload } from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";
import { forgotPasswordSchema } from "@/lib/validators/auth";

export async function POST(request: NextRequest) {
  const validated = await validateMutationPayload(
    request,
    forgotPasswordSchema,
  );
  if (!validated.ok) {
    return validated.response;
  }

  const upstream = await callLaravelApi("/api/v1/auth/forgot-password", {
    method: "POST",
    body: validated.data,
  });

  return relayUpstreamJson(request, upstream);
}
