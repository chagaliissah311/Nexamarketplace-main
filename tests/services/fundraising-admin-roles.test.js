import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  requireAdmin: vi.fn(),
  isAdmin: vi.fn(),
  rateLimit: vi.fn(),
  membership: vi.fn(),
  target: vi.fn(),
  list: vi.fn(),
  upsert: vi.fn(),
  disable: vi.fn(),
  audit: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth, currentUser: vi.fn() }));
vi.mock("@/lib/adminAuth", () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit: mocks.rateLimit }));
vi.mock("@/modules/administration", () => ({ isAdministrationUserAdmin: mocks.isAdmin, createAuditLog: mocks.audit }));
vi.mock("@/modules/fundraising/admin.repository.js", () => ({
  findFundraisingAdminMembership: mocks.membership,
  findFundraisingAdminTargetUser: mocks.target,
  listFundraisingAdminMemberships: mocks.list,
  upsertFundraisingAdminMembership: mocks.upsert,
  disableFundraisingAdminMembership: mocks.disable,
}));

import { getFundraisingAdminRole, grantFundraisingAdminRole, requireFundraisingAdminRole, revokeFundraisingAdminRole } from "../../modules/fundraising/fundraising-admin.service.js";

describe("fundraising admin RBAC", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockResolvedValue({ userId: "staff-1" });
    mocks.membership.mockResolvedValue({ userId: "staff-1", role: "moderator", isActive: true });
    mocks.requireAdmin.mockResolvedValue({ authorized: false, userId: "staff-1", reason: "Forbidden" });
    mocks.isAdmin.mockResolvedValue(false);
    mocks.rateLimit.mockResolvedValue({ allowed: true });
  });

  it("allows a moderator to moderate but not assign staff roles", async () => {
    await expect(requireFundraisingAdminRole(new Request("https://example.test"), ["super_admin", "moderator"]))
      .resolves.toMatchObject({ authorized: true, role: "moderator" });
    await expect(requireFundraisingAdminRole(new Request("https://example.test"), ["super_admin"]))
      .resolves.toMatchObject({ authorized: false, role: "moderator" });
  });

  it("gives marketplace admins super-admin access despite a narrower fundraising membership", async () => {
    mocks.isAdmin.mockResolvedValue(true);
    await expect(requireFundraisingAdminRole(new Request("https://example.test"), ["super_admin"]))
      .resolves.toMatchObject({ authorized: true, role: "super_admin" });
    await expect(getFundraisingAdminRole("staff-1")).resolves.toBe("super_admin");
    expect(mocks.requireAdmin).not.toHaveBeenCalled();
  });

  it("lets super admins assign roles and audits grants/revocations", async () => {
    mocks.target.mockResolvedValue({ id: "staff-2" });
    mocks.upsert.mockResolvedValue({ id: "membership-1", userId: "staff-2", role: "finance", isActive: true });
    mocks.disable.mockResolvedValue({ id: "membership-1", userId: "staff-2", role: "finance", isActive: false });

    await expect(grantFundraisingAdminRole("staff-1", { userId: "staff-2", role: "finance" })).resolves.toMatchObject({ role: "finance" });
    await expect(revokeFundraisingAdminRole("staff-1", "staff-2")).resolves.toMatchObject({ isActive: false });
    expect(mocks.audit).toHaveBeenCalledTimes(2);
  });

  it("returns only active membership roles to server layouts", async () => {
    await expect(getFundraisingAdminRole("staff-1")).resolves.toBe("moderator");
    mocks.membership.mockResolvedValueOnce({ userId: "staff-1", role: "moderator", isActive: false });
    await expect(getFundraisingAdminRole("staff-1")).resolves.toBeNull();
  });

  it("rate-limits authenticated admin requests and reports a 429 status", async () => {
    mocks.rateLimit.mockResolvedValueOnce({ allowed: false });
    await expect(requireFundraisingAdminRole(new Request("https://example.test", { method: "PATCH" }), ["moderator"]))
      .resolves.toMatchObject({ authorized: false, status: 429, role: null });
    expect(mocks.rateLimit).toHaveBeenCalledWith("fundraising-admin:staff-1:PATCH", 30, 60_000, { failClosed: true });
  });
});