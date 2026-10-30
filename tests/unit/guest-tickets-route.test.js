import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  checkRateLimit: vi.fn(),
  cookies: vi.fn(),
  fulfillOrder: vi.fn(),
  hashToken: vi.fn(),
  listAccess: vi.fn(),
  queueFulfillment: vi.fn(),
  error: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies: mocks.cookies }));
vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit: mocks.checkRateLimit }));
vi.mock("@/lib/logger", () => ({ default: { child: () => ({ error: mocks.error }) } }));
vi.mock("@/modules/orders", () => ({
  GUEST_TICKET_ACCESS_COOKIE: "nexa_guest_ticket_access",
  fulfillPaidOrder: mocks.fulfillOrder,
  hashGuestTicketAccessToken: mocks.hashToken,
  listGuestTicketAccess: mocks.listAccess,
  queueOrderFulfillment: mocks.queueFulfillment,
}));

import { GET } from "@/app/api/guest/tickets/route.js";

describe("guest ticket access route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.cookies.mockResolvedValue({
      get: vi.fn().mockReturnValue({ value: "private-token" }),
    });
    mocks.checkRateLimit.mockResolvedValue({ allowed: true });
    mocks.hashToken.mockReturnValue("hashed-private-token");
    mocks.fulfillOrder.mockResolvedValue([{ ticketCode: "TICKET-1" }]);
    mocks.listAccess.mockResolvedValue({
      orders: [{ id: "paid-order", isPaid: true, status: "CONFIRMED", tickets: [] }],
    });
    mocks.queueFulfillment.mockResolvedValue({ queued: true });
  });

  it("requeues fulfillment for a paid order without active tickets", async () => {
    mocks.listAccess
      .mockResolvedValueOnce({
        orders: [{ id: "paid-order", isPaid: true, status: "CONFIRMED", tickets: [] }],
      })
      .mockResolvedValueOnce({
        orders: [{ id: "paid-order", isPaid: true, status: "CONFIRMED", tickets: [{ ticketCode: "TICKET-1" }] }],
      });

    const response = await GET();
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.fulfillOrder).toHaveBeenCalledWith("paid-order");
    expect(payload.orders[0].tickets[0].ticketCode).toBe("TICKET-1");
    expect(mocks.listAccess).toHaveBeenCalledTimes(2);
    expect(mocks.checkRateLimit).toHaveBeenCalledWith(
      "guest-ticket-fulfillment:hashed-private-token",
      1,
      30_000,
    );
    expect(mocks.queueFulfillment).toHaveBeenCalledWith(["paid-order"]);
  });

  it("does not requeue review-required orders or when the rate limit is closed", async () => {
    mocks.checkRateLimit.mockResolvedValue({ allowed: false });
    mocks.listAccess.mockResolvedValue({
      orders: [
        { id: "paid-order", isPaid: true, status: "CONFIRMED", tickets: [] },
        { id: "review-order", isPaid: true, status: "REQUIRES_REVIEW", tickets: [] },
      ],
    });

    const response = await GET();

    expect(response.status).toBe(200);
    expect(mocks.queueFulfillment).not.toHaveBeenCalled();
  });

  it("returns an explicit error if synchronous guest ticket issuance fails", async () => {
    mocks.fulfillOrder.mockRejectedValue(new Error("Ticket tier missing"));

    const response = await GET();
    const payload = await response.json();

    expect(response.status).toBe(503);
    expect(payload.error).toContain("Unable to prepare tickets");
    expect(mocks.error).toHaveBeenCalledWith(
      { err: expect.any(Error) },
      "Failed to fulfill paid guest tickets during access recovery",
    );
  });

  it("returns ticket access even when fulfillment requeueing fails and logs the failure", async () => {
    mocks.queueFulfillment.mockRejectedValue(new Error("Inngest unavailable"));

    const response = await GET();

    expect(response.status).toBe(200);
    expect(mocks.error).toHaveBeenCalledWith(
      { err: expect.any(Error) },
      "Failed to queue guest ticket email delivery",
    );
  });
});
