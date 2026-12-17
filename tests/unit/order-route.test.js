import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.hoisted(() => vi.fn());
const ensureUserMock = vi.hoisted(() => vi.fn());
const rateLimitMock = vi.hoisted(() => vi.fn());
const placeOrderMock = vi.hoisted(() => vi.fn());
const cookiesMock = vi.hoisted(() => vi.fn());
const guestCheckoutEnabledMock = vi.hoisted(() => vi.fn());
const createGuestTokenMock = vi.hoisted(() => vi.fn());
const findGuestCheckoutMock = vi.hoisted(() => vi.fn());
const hashGuestTokenMock = vi.hoisted(() => vi.fn());
const sendGuestAccessEmailMock = vi.hoisted(() => vi.fn());
const createAuditLogMock = vi.hoisted(() => vi.fn().mockResolvedValue(true));

vi.mock("@clerk/nextjs/server", () => ({ auth: authMock }));
vi.mock("next/headers", () => ({ cookies: cookiesMock }));
vi.mock("@/lib/ensureAuthenticatedUser", () => ({ ensureAuthenticatedUser: ensureUserMock }));
vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit: rateLimitMock }));
vi.mock("@/modules/orders/index.js", () => ({
  placeOrder: placeOrderMock,
  createGuestTicketAccessToken: createGuestTokenMock,
  findGuestCheckoutByRequestId: findGuestCheckoutMock,
  hashGuestTicketAccessToken: hashGuestTokenMock,
  isGuestTicketCheckoutEnabled: guestCheckoutEnabledMock,
  GUEST_TICKET_ACCESS_COOKIE: "nexa_guest_ticket_access",
  GUEST_TICKET_ACCESS_TTL_SECONDS: 31_536_000,
}));
vi.mock("@/lib/ticketEmail", () => ({ sendGuestTicketAccessEmail: sendGuestAccessEmailMock }));
vi.mock("@/modules/administration", () => ({ createAuditLog: createAuditLogMock }));
vi.mock("@/lib/logger", () => ({ default: { child: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }) } }));

import { POST } from "@/app/api/order/route.js";

describe("order route buyer synchronization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.mockResolvedValue({ userId: "buyer-1" });
    guestCheckoutEnabledMock.mockReturnValue(false);
    createGuestTokenMock.mockReturnValue("A".repeat(43));
    findGuestCheckoutMock.mockResolvedValue(null);
    hashGuestTokenMock.mockReturnValue("f".repeat(64));
    sendGuestAccessEmailMock.mockResolvedValue({ queued: true, provider: "resend" });
    ensureUserMock.mockResolvedValue({ id: "buyer-1" });
    rateLimitMock.mockResolvedValue({ allowed: true, resetAt: Date.now() + 60_000 });
    cookiesMock.mockResolvedValue({ get: vi.fn().mockReturnValue(undefined) });
    placeOrderMock.mockResolvedValue([{ id: "order-1", total: 25, orderItems: [] }]);
  });

  it("ensures the Clerk buyer exists locally before creating an order", async () => {
    const request = new Request("http://localhost/api/order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: [{ productId: "product-1", quantity: 1 }],
        paymentMethod: "MPESA",
      }),
    });

    const response = await POST(request);

    expect(response.status).toBe(201);
    expect(ensureUserMock).toHaveBeenCalledWith("buyer-1");
    expect(ensureUserMock.mock.invocationCallOrder[0]).toBeLessThan(placeOrderMock.mock.invocationCallOrder[0]);
  });

  it("passes the signed cookie token before the localStorage fallback", async () => {
    cookiesMock.mockResolvedValue({
      get: vi.fn((name) => ({
        ambassador_referral: { value: "signed-cookie-token" },
        contestant_referral: { value: "signed-contestant-token" },
      })[name]),
    });
    const request = new Request("http://localhost/api/order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: [{ productId: "event-product", quantity: 1, ticketTierId: "tier-1" }],
        paymentMethod: "MPESA",
        referralTokenFallback: "signed-fallback-token",
        ambassadorPromoCode: "SARAH10",
      }),
    });

    const response = await POST(request);

    expect(response.status).toBe(201);
    expect(placeOrderMock).toHaveBeenCalledWith("buyer-1", expect.objectContaining({
      ambassadorPromoCode: "SARAH10",
      referralTokens: ["signed-cookie-token", "signed-fallback-token"],
      contestantReferralTokens: ["signed-contestant-token"],
    }));
  });

  it("returns the allowlisted own-store validation message instead of a generic 500", async () => {
    placeOrderMock.mockRejectedValue(new Error("You cannot order your own products."));
    const request = new Request("http://localhost/api/order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: [{ productId: "product-1", quantity: 1 }],
        paymentMethod: "MPESA",
      }),
    });

    const response = await POST(request);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "You cannot order your own products." });
  });

  it("allows ticket guests only when the server flag is enabled and issues private access", async () => {
    authMock.mockResolvedValue({ userId: null });
    guestCheckoutEnabledMock.mockReturnValue(true);
    cookiesMock.mockResolvedValue({
      get: vi.fn().mockReturnValue(undefined),
    });
    const request = new Request("http://localhost/api/order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: "forged-user",
        items: [{
          productId: "event-product",
          quantity: 1,
          ticketTierId: "tier-1",
          price: 0.01,
          attendeeData: { name: "Guest Buyer", email: "guest@example.com", phone: "254700000000" },
        }],
        paymentMethod: "PAYHERO",
        checkoutRequestId: "00000000-0000-4000-8000-000000000001",
        guestContact: { name: "Guest Buyer", email: "guest@example.com", phone: "254700000000" },
      }),
    });

    const response = await POST(request);
    const payload = await response.json();

    expect(response.status).toBe(201);
    expect(placeOrderMock).toHaveBeenCalledWith(null, expect.objectContaining({
      guestCheckout: expect.objectContaining({
        requestId: "00000000-0000-4000-8000-000000000001",
        tokenHash: "f".repeat(64),
      }),
    }));
    expect(placeOrderMock.mock.calls[0][1].userId).toBeUndefined();
    expect(createAuditLogMock).not.toHaveBeenCalled();
    expect(sendGuestAccessEmailMock).toHaveBeenCalledWith(expect.objectContaining({ to: "guest@example.com" }));
    expect(payload.guestAccessEmailSent).toBe(true);
    expect(response.headers.get("set-cookie")).toContain("HttpOnly");
    expect(response.headers.get("set-cookie")).toContain("nexa_guest_ticket_access=");
  });

  it("rejects guest checkout server-side when the flag is disabled", async () => {
    authMock.mockResolvedValue({ userId: null });
    guestCheckoutEnabledMock.mockReturnValue(false);
    const request = new Request("http://localhost/api/order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: [{ productId: "event-product", quantity: 1, ticketTierId: "tier-1" }],
        paymentMethod: "PAYHERO",
        checkoutRequestId: "00000000-0000-4000-8000-000000000001",
        guestContact: { name: "Guest Buyer", email: "guest@example.com", phone: "254700000000" },
      }),
    });

    const response = await POST(request);

    expect(response.status).toBe(403);
    expect(placeOrderMock).not.toHaveBeenCalled();
    expect(ensureUserMock).not.toHaveBeenCalled();
  });
});
