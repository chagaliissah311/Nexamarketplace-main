import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  checkRateLimit: vi.fn(),
  userFindUnique: vi.fn(),
  listStayBookingsForUser: vi.fn(),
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
vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit: mocks.checkRateLimit }));
vi.mock("@/modules/identity", () => ({ findUser: mocks.userFindUnique }));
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
  listStayBookingsForUser: mocks.listStayBookingsForUser,
  reconcilePayHeroStayPayment: mocks.reconcilePayHeroStayPayment,
  reconcileUnmatchedMpesaPayment: vi.fn(),
  reconcileUnmatchedPesapalPayment: vi.fn(),
  settleMpesaStayPayment: vi.fn(),
  settlePesapalStayPayment: vi.fn(),
  isStayMockPaymentEnabled: mocks.isStayMockPaymentEnabled,
}));
vi.mock("@/lib/logger", () => ({ default: mocks.logger }));

import { GET, POST } from "@/app/api/stays/bookings/route.js";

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

describe("stay booking WhatsApp contacts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects unauthenticated booking-list requests", async () => {
    mocks.auth.mockResolvedValue({ userId: null });

    const response = await GET();

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "Unauthorized" });
    expect(mocks.listStayBookingsForUser).not.toHaveBeenCalled();
  });

  it("returns the host number to confirmed guests and the guest number to confirmed hosts only", async () => {
    mocks.auth.mockResolvedValue({ userId: "guest-1" });
    const bookings = [
      {
        id: "guest-booking",
        status: "CONFIRMED",
        paymentAttempts: [{ paymentDestination: "0719802774" }],
        guest: { phoneNumber: "+254700000001" },
        unit: { accommodation: { product: { store: { userId: "host-1", contact: "254700000002", user: { phoneNumber: null } } } } },
      },
      {
        id: "pending-booking",
        status: "PENDING",
        paymentAttempts: [],
        guest: { phoneNumber: "+254700000001" },
        unit: { accommodation: { product: { store: { userId: "host-1", contact: "254700000002", user: { phoneNumber: null } } } } },
      },
    ];
    mocks.listStayBookingsForUser.mockResolvedValue(bookings);

    const guestResponse = await GET();
    const guestData = await guestResponse.json();
    expect(mocks.listStayBookingsForUser).toHaveBeenNthCalledWith(1, "guest-1");
    expect(guestData.bookings.map(({ isHost, whatsappContact }) => [isHost, whatsappContact])).toEqual([
      [false, "254700000002"],
      [false, null],
    ]);
    expect(guestData.bookings[0].paymentAttempts).toBeUndefined();
    expect(guestData.bookings[0].guest.phoneNumber).toBeUndefined();
    expect(guestData.bookings[0].unit.accommodation.product.store.contact).toBeUndefined();
    expect(guestData.bookings[0].unit.accommodation.product.store.user).toBeUndefined();

    mocks.auth.mockResolvedValue({ userId: "host-1" });
    const hostResponse = await GET();
    const hostData = await hostResponse.json();
    expect(mocks.listStayBookingsForUser).toHaveBeenNthCalledWith(2, "host-1");
    expect(hostData.bookings.map(({ isHost, whatsappContact }) => [isHost, whatsappContact])).toEqual([
      [true, "0719802774"],
      [true, null],
    ]);
    expect(hostData.bookings[0].guest.phoneNumber).toBeUndefined();
    expect(hostData.bookings[0].paymentAttempts).toBeUndefined();
  });
});
