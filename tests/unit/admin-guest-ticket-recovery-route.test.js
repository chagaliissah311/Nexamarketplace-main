import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  checkRateLimit: vi.fn(),
  audit: vi.fn(),
  createRecoveryLink: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/lib/adminAuth", () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit: mocks.checkRateLimit }));
vi.mock("@/modules/administration", () => ({ createAuditLog: mocks.audit }));
vi.mock("@/modules/orders", () => ({ createGuestTicketRecoveryLinkForAdmin: mocks.createRecoveryLink }));
vi.mock("@/lib/logger", () => ({ default: { child: () => ({ error: mocks.error }) } }));

import { POST } from "@/app/api/admin/orders/ticket-recovery/route.js";

function request(body) {
  return new Request("https://nexa.example/api/admin/orders/ticket-recovery", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.12" },
    body: JSON.stringify(body),
  });
}

describe("admin guest ticket recovery route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAdmin.mockResolvedValue({ authorized: true, userId: "admin-1" });
    mocks.checkRateLimit.mockResolvedValue({ allowed: true });
    mocks.createRecoveryLink.mockResolvedValue({
      orderId: "order-1",
      recipient: "buyer@example.com",
      accessUrl: "https://nexa.example/guest/tickets#token",
    });
    mocks.audit.mockResolvedValue(true);
  });

  it("returns a recovery link for a Gmail draft and records which admin generated it", async () => {
    const response = await POST(request({ orderId: "order-1", email: "buyer@example.com" }));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      success: true,
      accessUrl: "https://nexa.example/guest/tickets#token",
    });
    expect(mocks.createRecoveryLink).toHaveBeenCalledWith({
      orderId: "order-1",
      email: "buyer@example.com",
      origin: "https://nexa.example",
    });
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({
      userId: "admin-1",
      entityType: "ORDER",
      entityId: "order-1",
      action: "GUEST_TICKET_RECOVERY_LINK_GENERATED",
      details: { recipient: "buyer@example.com" },
    }));
  });

  it("requires admin authorization", async () => {
    mocks.requireAdmin.mockResolvedValue({ authorized: false, userId: null });

    const response = await POST(request({ orderId: "order-1", email: "buyer@example.com" }));

    expect(response.status).toBe(401);
    expect(mocks.createRecoveryLink).not.toHaveBeenCalled();
  });

  it("rejects invalid recipient emails", async () => {
    const response = await POST(request({ orderId: "order-1", email: "not-an-email" }));

    expect(response.status).toBe(400);
    expect(mocks.createRecoveryLink).not.toHaveBeenCalled();
  });

  it("does not generate a link if the fail-closed admin rate limit is unavailable", async () => {
    mocks.checkRateLimit.mockResolvedValue({ allowed: false, status: 503 });

    const response = await POST(request({ orderId: "order-1", email: "buyer@example.com" }));

    expect(response.status).toBe(503);
    expect(mocks.createRecoveryLink).not.toHaveBeenCalled();
  });
});
