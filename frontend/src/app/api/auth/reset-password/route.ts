import { NextRequest } from "next/server";
import { relayUpstreamJson, validateMutationPayload } from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";
import { resetPasswordSchema } from "@/lib/validators/auth";

export async function POST(request: NextRequest) {
  const validated = await validateMutationPayload(request, resetPasswordSchema);
  if (!validated.ok) {
    return validated.response;
  }

  const upstream = await callLaravelApi("/api/v1/auth/reset-password", {
    method: "POST",
    body: validated.data,
  });

  return relayUpstreamJson(request, upstream);
}
