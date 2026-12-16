// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const cookieJar = new Map<string, string>();
const mockCookieStore = {
  get: vi.fn((name: string) => {
    const value = cookieJar.get(name);
    return value !== undefined ? { name, value } : undefined;
  }),
  set: vi.fn(),
  delete: vi.fn(),
};

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => mockCookieStore),
}));

import { GET as auditLogsGet } from "@/app/api/admin/audit-logs/route";
import { GET as dashboardGet } from "@/app/api/admin/dashboard/route";
import { PATCH as categoryPatch } from "@/app/api/admin/settings/categories/[id]/route";
import { PATCH as indicatorPatch } from "@/app/api/admin/settings/indicators/[id]/route";
import { POST as indicatorPost } from "@/app/api/admin/settings/indicators/route";
import { GET as settingsGet } from "@/app/api/admin/settings/route";
import { POST as userRestorePost } from "@/app/api/admin/users/[id]/restore/route";
import { PATCH as userRolesPatch } from "@/app/api/admin/users/[id]/roles/route";
import { DELETE as userDelete } from "@/app/api/admin/users/[id]/route";
import { PATCH as userStatusPatch } from "@/app/api/admin/users/[id]/status/route";
import { GET as usersGet } from "@/app/api/admin/users/route";

function makeReq(
  url: string,
  method: string,
  body?: unknown,
  headers: Record<string, string> = {},
): NextRequest {
  return new NextRequest(url, {
    method,
    headers: {
      host: "127.0.0.1:3000",
      origin: "http://127.0.0.1:3000",
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("Issue #31 Admin Governance, Settings, Audit Logs & User Soft-Delete BFF Routes", () => {
  beforeEach(() => {
    cookieJar.clear();
    process.env.LARAVEL_API_URL = "http://127.0.0.1:4010";
    vi.restoreAllMocks();
  });

  it("enforces cookie auth, query validation, same-origin CSRF, and integer id checks", async () => {
    const unauthDash = await dashboardGet(
      new NextRequest("http://127.0.0.1:3000/api/admin/dashboard"),
    );
    expect(unauthDash.status).toBe(401);

    cookieJar.set("igrs_auth_token", "admin-token");

    const crossOriginDelete = await userDelete(
      makeReq("http://127.0.0.1:3000/api/admin/users/4", "DELETE", undefined, {
        origin: "https://evil.example",
      }),
      { params: Promise.resolve({ id: "4" }) },
    );
    expect(crossOriginDelete.status).toBe(403);

    const badIdRestore = await userRestorePost(
      makeReq("http://127.0.0.1:3000/api/admin/users/xyz/restore", "POST"),
      { params: Promise.resolve({ id: "xyz" }) },
    );
    expect(badIdRestore.status).toBe(400);

    const badDateRange = await auditLogsGet(
      new NextRequest(
        "http://127.0.0.1:3000/api/admin/audit-logs?date_from=2026-12-15&date_to=2026-12-10",
      ),
    );
    expect(badDateRange.status).toBe(422);

    const badTrashedFilter = await usersGet(
      new NextRequest(
        "http://127.0.0.1:3000/api/admin/users?include_trashed=invalid",
      ),
    );
    expect(badTrashedFilter.status).toBe(422);
  });

  it("blocks RULE-02 prohibited fields on category/indicator PATCH and normalizes indicator code on POST", async () => {
    cookieJar.set("igrs_auth_token", "admin-token");

    const prohibitedCat = await categoryPatch(
      makeReq("http://127.0.0.1:3000/api/admin/settings/categories/1", "PATCH", {
        code: "14+",
        name: "Usia 14+",
        description: "Mencoba ubah kode kategori resmi.",
      }),
      { params: Promise.resolve({ id: "1" }) },
    );
    expect(prohibitedCat.status).toBe(422);
    const prohibitedCatBody = (await prohibitedCat.json()) as {
      errors?: Record<string, string[]>;
    };
    expect(prohibitedCatBody.errors?.code?.length).toBeGreaterThan(0);

    const prohibitedIndCode = await indicatorPatch(
      makeReq("http://127.0.0.1:3000/api/admin/settings/indicators/2", "PATCH", {
        code: "changed_code",
        name: "Nama Baru",
      }),
      { params: Promise.resolve({ id: "2" }) },
    );
    expect(prohibitedIndCode.status).toBe(422);

    const emptyPatch = await categoryPatch(
      makeReq("http://127.0.0.1:3000/api/admin/settings/categories/1", "PATCH", {}),
      { params: Promise.resolve({ id: "1" }) },
    );
    expect(emptyPatch.status).toBe(422);

    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({ message: "Created", data: { id: 9, code: "gacha_box" } }),
        { status: 201, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const createRes = await indicatorPost(
      makeReq("http://127.0.0.1:3000/api/admin/settings/indicators", "POST", {
        code: "  GACHA_BOX ",
        name: "Mekanik Gacha",
        description: "Pembelian item acak berbayar dalam game.",
        default_min_age_category_id: 4,
      }),
    );
    expect(createRes.status).toBe(201);
    const sentPayload = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as {
      code: string;
    };
    expect(sentPayload.code).toBe("gacha_box");
  });

  it("allows bodyless user archive/restore, forwards user/settings/audit queries safely, and clears suspended cookies", async () => {
    cookieJar.set("igrs_auth_token", "admin-token");

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: [] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "Archived", data: { id: 4 } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "Restored", data: { id: 4 } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "Roles ok", data: { id: 4 } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "Status ok", data: { id: 4 } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ message: "Suspended", code: "ACCOUNT_SUSPENDED" }),
          { status: 403, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const usersRes = await usersGet(
      new NextRequest(
        "http://127.0.0.1:3000/api/admin/users?role=all&account_status=all&include_trashed=true&page=2",
      ),
    );
    expect(usersRes.status).toBe(200);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      "http://127.0.0.1:4010/api/v1/admin/users?include_trashed=true&page=2",
    );

    const delRes = await userDelete(
      makeReq("http://127.0.0.1:3000/api/admin/users/4", "DELETE"),
      { params: Promise.resolve({ id: "4" }) },
    );
    expect(delRes.status).toBe(200);

    const restoreRes = await userRestorePost(
      makeReq("http://127.0.0.1:3000/api/admin/users/4/restore", "POST"),
      { params: Promise.resolve({ id: "4" }) },
    );
    expect(restoreRes.status).toBe(200);

    const rolesRes = await userRolesPatch(
      makeReq("http://127.0.0.1:3000/api/admin/users/4/roles", "PATCH", {
        role_slugs: ["player", "evaluator"],
      }),
      { params: Promise.resolve({ id: "4" }) },
    );
    expect(rolesRes.status).toBe(200);

    const statusRes = await userStatusPatch(
      makeReq("http://127.0.0.1:3000/api/admin/users/4/status", "PATCH", {
        account_status: "suspended",
        reason: "Pelanggaran berulang.",
      }),
      { params: Promise.resolve({ id: "4" }) },
    );
    expect(statusRes.status).toBe(200);

    const settingsRes = await settingsGet(
      new NextRequest("http://127.0.0.1:3000/api/admin/settings"),
    );
    expect(settingsRes.status).toBe(403);
    expect(settingsRes.headers.get("set-cookie")).toContain("igrs_auth_token=");
  });
});
