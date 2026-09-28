import { beforeEach, describe, expect, it, vi } from "vitest";

const requireAdminMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/adminAuth", () => ({ requireAdmin: requireAdminMock }));

import { GET } from "@/app/api/admin/access/route.js";

describe("admin access endpoint", () => {
  beforeEach(() => vi.clearAllMocks());

  it("allows an account with admin privileges", async () => {
    requireAdminMock.mockResolvedValue({ authorized: true, userId: "admin-1" });

    const response = await GET(new Request("https://example.test/api/admin/access"));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ isAdmin: true });
  });

  it("does not grant the admin entry to other accounts", async () => {
    requireAdminMock.mockResolvedValue({ authorized: false, userId: "buyer-1" });

    const response = await GET(new Request("https://example.test/api/admin/access"));

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ isAdmin: false });
  });
});