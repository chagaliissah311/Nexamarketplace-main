import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  checkRateLimit: vi.fn(),
  userFindUnique: vi.fn(),
  createStayHold: vi.fn(),
  createStayPaymentAttempt: vi.fn(),
  attachStayPaymentReference: vi.fn(),
  reconcilePayHeroStayPayment: vi.fn(),
  initiatePayHeroPayment: vi.fn(),
  getPayHeroTransactionStatus: vi.fn(),
  isStayMockPaymentEnabled: vi.fn(),
  logger: { child: () => ({ error: vi.fn() }) },
}));

vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/lib/prisma.js", () => ({ default: { user: { findUnique: mocks.userFindUnique } } }));
vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit: mocks.checkRateLimit }));
vi.mock("@/lib/pesapal", () => ({
  getPesapalConfig: vi.fn(),
  normalizePesapalBillingAddress: vi.fn(),
  submitPesapalOrder: vi.fn(),
  getPesapalTransactionStatus: vi.fn(),
}));
vi.mock("@/lib/payhero", () => ({
  initiatePayHeroPayment: mocks.initiatePayHeroPayment,
  getPayHeroTransactionStatus: mocks.getPayHeroTransactionStatus,
}));
vi.mock("@/lib/mpesaStkPush", () => ({ initiateMpesaStkPush: vi.fn(), normalizeKenyanMpesaPhone: vi.fn() }));
vi.mock("@/lib/mpesaStkQuery", () => ({ verifyStkPayment: vi.fn() }));
vi.mock("@/modules/stays/index.js", () => ({
  attachStayPaymentReference: mocks.attachStayPaymentReference,
  createStayHold: mocks.createStayHold,
  createStayPaymentAttempt: mocks.createStayPaymentAttempt,
  expireStayBooking: vi.fn(),
  expireUnstartedStayPaymentAttempt: vi.fn(),
  markStayPaymentAttemptForReview: vi.fn(),
  reconcilePayHeroStayPayment: mocks.reconcilePayHeroStayPayment,
  reconcileUnmatchedMpesaPayment: vi.fn(),
  reconcileUnmatchedPesapalPayment: vi.fn(),
  settleMpesaStayPayment: vi.fn(),
  settlePesapalStayPayment: vi.fn(),
}));
vi.mock("@/modules/stays/stay-payment-mode.js", () => ({ isStayMockPaymentEnabled: mocks.isStayMockPaymentEnabled }));
vi.mock("@/lib/logger", () => ({ default: mocks.logger }));

import { POST } from "@/app/api/stays/bookings/route.js";

function request() {
  return new Request("https://example.test/api/stays/bookings", {
    method: "POST",
    headers: { "Content-Type": "application/json", origin: "https://example.test" },
    body: JSON.stringify({
      unitId: "unit-1",
      checkIn: "2026-11-01",
      checkOut: "2026-11-03",
      guests: 2,
      rooms: 1,
      paymentMethod: "PAYHERO",
      phone: "0712345678",
    }),
  });
}

describe("stay PayHero checkout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockResolvedValue({ userId: "guest-1" });
    mocks.checkRateLimit.mockResolvedValue({ allowed: true });
    mocks.isStayMockPaymentEnabled.mockReturnValue(false);
    mocks.createStayHold.mockResolvedValue({
      id: "booking-1",
      totalPriceSnapshot: "210.00",
      holdExpiresAt: new Date("2026-10-20T20:00:00Z"),
    });
    mocks.createStayPaymentAttempt.mockResolvedValue({ id: "attempt-1", reference: "attempt-ref" });
    mocks.initiatePayHeroPayment.mockResolvedValue({ reference: "provider-ref" });
    mocks.reconcilePayHeroStayPayment.mockResolvedValue({ handled: true, pending: true });
  });

  it("starts PayHero STK, stores its provider reference, and leaves booking pending until verified", async () => {
    const response = await POST(request());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      bookingId: "booking-1",
      status: "PENDING",
      payment: "STK_PUSH_SENT",
    });
    expect(mocks.createStayPaymentAttempt).toHaveBeenCalledWith("booking-1", "PAYHERO", {
      paymentDestination: "0712345678",
    });
    expect(mocks.initiatePayHeroPayment).toHaveBeenCalledWith(expect.objectContaining({
      amount: 210,
      phone: "0712345678",
      reference: "STAY-attempt-ref",
      callbackUrl: "https://example.test/api/payhero/callback",
    }));
    expect(mocks.attachStayPaymentReference).toHaveBeenCalledWith({
      bookingId: "booking-1",
      attemptId: "attempt-1",
      provider: "PAYHERO",
      providerReference: "provider-ref",
    });
    expect(mocks.reconcilePayHeroStayPayment).toHaveBeenCalledWith(
      ["STAY-attempt-ref", "provider-ref"],
      { getStatus: mocks.getPayHeroTransactionStatus },
    );
  });

  it("reports immediate confirmation if the provider is verified before checkout returns", async () => {
    mocks.reconcilePayHeroStayPayment.mockResolvedValue({ handled: true, settled: true });

    const response = await POST(request());

    await expect(response.json()).resolves.toMatchObject({
      bookingId: "booking-1",
      status: "CONFIRMED",
      payment: "VERIFIED",
    });
  });
});
