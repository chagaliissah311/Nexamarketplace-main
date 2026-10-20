import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  checkRateLimit: vi.fn(),
  listRequiredStayRefunds: vi.fn(),
  markStayRefundCompleted: vi.fn(),
}));

vi.mock("@/lib/adminAuth", () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit: mocks.checkRateLimit }));
vi.mock("@/modules/stays", () => ({
  listRequiredStayRefunds: mocks.listRequiredStayRefunds,
  markStayRefundCompleted: mocks.markStayRefundCompleted,
}));

import { GET, POST } from "@/app/api/admin/stay-refunds/route.js";

describe("admin stay refund route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAdmin.mockResolvedValue({ authorized: true, userId: "admin-1" });
    mocks.checkRateLimit.mockResolvedValue({ allowed: true });
  });

  it("rejects users without admin authorization", async () => {
    mocks.requireAdmin.mockResolvedValue({ authorized: false, userId: null, reason: "Unauthorized" });
    const response = await GET(new Request("https://example.test/api/admin/stay-refunds"));
    expect(response.status).toBe(401);
    expect(mocks.listRequiredStayRefunds).not.toHaveBeenCalled();
  });

  it("lists a bounded queue through the stays public module API", async () => {
    mocks.listRequiredStayRefunds.mockResolvedValue([{ id: "refund-1" }]);
    const response = await GET(new Request("https://example.test/api/admin/stay-refunds?limit=40"));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ refunds: [{ id: "refund-1" }] });
    expect(mocks.listRequiredStayRefunds).toHaveBeenCalledWith({ take: "40" });
  });

  it("uses the authenticated admin identity, not a caller-supplied actor", async () => {
    mocks.markStayRefundCompleted.mockResolvedValue({ id: "refund-1", status: "COMPLETED" });
    const response = await POST(new Request("https://example.test/api/admin/stay-refunds", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refundId: "refund-1", providerReference: "receipt-1", note: "Verified manual refund", adminId: "spoofed-admin" }),
    }));
    expect(response.status).toBe(200);
    expect(mocks.markStayRefundCompleted).toHaveBeenCalledWith(expect.objectContaining({ refundId: "refund-1", adminId: "admin-1" }));
  });

  it("fails closed if the admin refund rate limiter is unavailable", async () => {
    mocks.checkRateLimit.mockResolvedValue({ allowed: false, status: 503 });
    const response = await POST(new Request("https://example.test/api/admin/stay-refunds", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ refundId: "refund-1", providerReference: "receipt-1", note: "Verified manual refund" }),
    }));
    expect(response.status).toBe(503);
    expect(mocks.markStayRefundCompleted).not.toHaveBeenCalled();
  });
});
