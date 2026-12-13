import { NextRequest } from "next/server";
import { noStoreJson, relayUpstreamJson } from "@/lib/bff-security";
import { callLaravelApi } from "@/lib/laravel-client";
import { verifyEmailQuerySchema } from "@/lib/validators/auth";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const parsed = verifyEmailQuerySchema.safeParse({
    id: params.get("id") ?? "",
    hash: params.get("hash") ?? "",
    expires: params.get("expires") ?? "",
    signature: params.get("signature") ?? "",
  });

  if (!parsed.success) {
    return noStoreJson(
      {
        message: "Parameter verifikasi email tidak valid atau tidak lengkap.",
        code: "INVALID_VERIFICATION_QUERY",
        errors: parsed.error.flatten().fieldErrors,
      },
      400,
    );
  }

  const { id, hash, expires, signature } = parsed.data;
  const upstreamQuery = new URLSearchParams({ expires, signature }).toString();
  const upstream = await callLaravelApi(
    `/api/v1/auth/verify-email/${id}/${hash}?${upstreamQuery}`,
    { method: "GET" },
  );

  return relayUpstreamJson(request, upstream);
}
