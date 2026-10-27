import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock, quoteStayMock, getAvailableUnitsMock, inngestSendMock, invalidateStaySearchCacheMock } = vi.hoisted(() => ({
  prismaMock: {
    accommodationUnit: { findUnique: vi.fn() },
    availabilityBlock: { findFirst: vi.fn() },
    stayPaymentAttempt: { create: vi.fn(), findUnique: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn(), findMany: vi.fn() },
    unmatchedPayment: { upsert: vi.fn(), updateMany: vi.fn() },
    stayBooking: { create: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), updateMany: vi.fn(), findUnique: vi.fn() },
    sellerLedgerEntry: { createMany: vi.fn() },
    vendorBalance: { upsert: vi.fn() },
    $queryRaw: vi.fn(), $transaction: vi.fn(),
  },
  quoteStayMock: vi.fn(),
  getAvailableUnitsMock: vi.fn(),
  inngestSendMock: vi.fn(),
  invalidateStaySearchCacheMock: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/prisma.js", () => ({ default: prismaMock }));
vi.mock("@/modules/stays/stay-inventory.service.js", () => ({ quoteStay: quoteStayMock, getAvailableUnits: getAvailableUnitsMock }));
vi.mock("@/inngest/client", () => ({ inngest: { send: inngestSendMock } }));
vi.mock("@/lib/fundraisingEmail", () => ({ sendFundraisingEmail: vi.fn() }));
vi.mock("@/modules/stays/stay-search-cache.service.js", () => ({ invalidateStaySearchCache: invalidateStaySearchCacheMock }));

import { attachStayPaymentReference, createStayHold, createStayPaymentAttempt, expireStayHolds, listStayBookingsForUser, recordUnmatchedMpesaPayment, reconcilePayHeroStayPayment, reconcileStaleMpesaStayAttempts, reconcileUnmatchedMpesaPayment, settleMpesaStayPayment, settlePesapalStayPayment } from "@/modules/stays/index.js";

function dateAfterToday(days) {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function datePlusDays(value, days) {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

describe("stay booking holds and payment reconciliation", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    prismaMock.$transaction.mockImplementation((callback) => callback(prismaMock));
    prismaMock.$queryRaw.mockResolvedValue([{ id: "unit-1" }]);
    getAvailableUnitsMock.mockResolvedValue(1);
    prismaMock.stayBooking.findFirst.mockResolvedValue(null);
    prismaMock.sellerLedgerEntry.createMany.mockResolvedValue({ count: 1 });
    prismaMock.vendorBalance.upsert.mockResolvedValue({});
  });

  it("lists the same guest and host bookings with restricted payment attempts", async () => {
    const bookings = [{ id: "booking-1" }];
    prismaMock.stayBooking.findMany.mockResolvedValue(bookings);

    await expect(listStayBookingsForUser("user-1")).resolves.toBe(bookings);

    expect(prismaMock.stayBooking.findMany).toHaveBeenCalledWith({
      where: { OR: [{ guestId: "user-1" }, { unit: { accommodation: { product: { store: { userId: "user-1" } } } } }] },
      include: {
        refundRecord: true,
        paymentAttempts: {
          where: { status: "SUCCEEDED" },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { paymentDestination: true },
        },
        guest: { select: { id: true, name: true, email: true, phoneNumber: true } },
        unit: {
          include: {
            accommodation: {
              include: {
                product: {
                  select: {
                    id: true,
                    name: true,
                    location: true,
                    images: true,
                    store: { select: { userId: true, contact: true, user: { select: { phoneNumber: true } } } },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  });

  it("creates a 30-minute PENDING hold from the server quote", async () => {
    quoteStayMock.mockResolvedValue({ hostUserId: "other-host", checkIn: new Date("2026-11-01T00:00:00Z"), checkOut: new Date("2026-11-03T00:00:00Z"), guests: 2, nights: 2, nightlyPriceSnapshot: "100.00", cleaningFeeSnapshot: "10.00", totalPriceSnapshot: "210.00", currency: "KES" });
    prismaMock.stayBooking.create.mockResolvedValue({ id: "b-1" });
    const now = new Date("2026-10-20T10:00:00Z");
    await createStayHold({ guestId: "user-1", unitId: "unit-1", checkIn: "2026-11-01", checkOut: "2026-11-03", guests: 2, now });
    expect(prismaMock.stayBooking.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ holdExpiresAt: new Date("2026-10-20T10:30:00Z"), totalPriceSnapshot: "210.00" }) }));
    expect(invalidateStaySearchCacheMock).toHaveBeenCalledOnce();
  });

  it("confirms a verified M-Pesa payment received after ten minutes while the extended hold remains active", async () => {
    const paidAt = new Date("2026-10-20T10:12:00Z");
    prismaMock.stayPaymentAttempt.findUnique.mockResolvedValue({
      id: "a-1",
      booking: {
        id: "b-1",
        status: "PENDING",
        paymentReviewRequired: false,
        holdExpiresAt: new Date("2026-10-20T10:30:00Z"),
        totalPriceSnapshot: "210.00",
        unit: { accommodation: { product: { store: { userId: "host-1" } } } },
      },
    });
    prismaMock.stayBooking.updateMany.mockResolvedValue({ count: 1 });

    const result = await settleMpesaStayPayment("checkout-1", "0", {
      now: paidAt,
      verifyPayment: vi.fn().mockResolvedValue({ verified: true, status: "PAID", amount: 210 }),
    });

    expect(result).toMatchObject({ settled: true });
    expect(prismaMock.stayBooking.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ holdExpiresAt: { gt: paidAt } }),
      data: { status: "CONFIRMED", holdExpiresAt: null },
    }));
    expect(prismaMock.sellerLedgerEntry.createMany).toHaveBeenCalledWith(expect.objectContaining({
      data: [expect.objectContaining({ userId: "host-1", amount: "210.00", referenceType: "STAY_BOOKING", referenceId: "b-1" })],
      skipDuplicates: true,
    }));
    expect(prismaMock.vendorBalance.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: "host-1" }, update: { balance: { increment: "210.00" } },
    }));
  });

  it("rejects a ten-year hold before opening a database transaction", async () => {
    const checkIn = dateAfterToday(1);
    const checkOut = new Date(`${checkIn}T00:00:00.000Z`);
    checkOut.setUTCFullYear(checkOut.getUTCFullYear() + 10);
    await expect(createStayHold({
      guestId: "guest-1", unitId: "unit-1", checkIn,
      checkOut: checkOut.toISOString().slice(0, 10), guests: 1,
    })).rejects.toThrow("cannot exceed 90 nights");
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(prismaMock.$queryRaw).not.toHaveBeenCalled();
  });

  it("permits a 90-night hold and rejects 91 nights before locking the unit", async () => {
    const checkIn = dateAfterToday(1);
    const checkOut90 = datePlusDays(checkIn, 90);
    quoteStayMock.mockResolvedValue({
      hostUserId: "other-host",
      checkIn: new Date(`${checkIn}T00:00:00Z`), checkOut: new Date(`${checkOut90}T00:00:00Z`),
      guests: 1, nights: 90, nightlyPriceSnapshot: "100.00", cleaningFeeSnapshot: "0.00",
      totalPriceSnapshot: "9000.00", currency: "KES",
    });
    prismaMock.stayBooking.create.mockResolvedValue({ id: "90-night-hold" });

    await expect(createStayHold({ guestId: "guest-1", unitId: "unit-1", checkIn, checkOut: checkOut90, guests: 1 }))
      .resolves.toMatchObject({ id: "90-night-hold" });

    prismaMock.$transaction.mockClear();
    prismaMock.$queryRaw.mockClear();
    await expect(createStayHold({ guestId: "guest-1", unitId: "unit-1", checkIn, checkOut: datePlusDays(checkIn, 91), guests: 1 }))
      .rejects.toThrow("cannot exceed 90 nights");
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(prismaMock.$queryRaw).not.toHaveBeenCalled();
  });

  it("stores the requested room count with the server quote", async () => {
    getAvailableUnitsMock.mockResolvedValue(3);
    quoteStayMock.mockResolvedValue({ hostUserId: "other-host", checkIn: new Date("2026-11-01Z"), checkOut: new Date("2026-11-03Z"), guests: 4, rooms: 2, nights: 2, nightlyPriceSnapshot: "100.00", cleaningFeeSnapshot: "10.00", totalPriceSnapshot: "410.00", currency: "KES" });
    prismaMock.stayBooking.create.mockResolvedValue({ id: "multi-room" });
    await createStayHold({ guestId: "guest-1", unitId: "unit-1", checkIn: "2026-11-01", checkOut: "2026-11-03", guests: 4, rooms: 2 });
    expect(quoteStayMock).toHaveBeenCalledWith("unit-1", new Date("2026-11-01T00:00:00.000Z"), new Date("2026-11-03T00:00:00.000Z"), 4, prismaMock, 2, { includeHostOwner: true });
    expect(prismaMock.stayBooking.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ rooms: 2 }) }));
  });

  it("rejects a hold when blocks reduce remaining room capacity while holding the unit lock", async () => {
    getAvailableUnitsMock.mockResolvedValue(0);
    quoteStayMock.mockResolvedValue({ hostUserId: "other-host", checkIn: new Date("2026-11-01Z"), checkOut: new Date("2026-11-03Z"), nights: 2, nightlyPriceSnapshot: "100.00", cleaningFeeSnapshot: "0.00", totalPriceSnapshot: "200.00", currency: "KES" });
    await expect(createStayHold({ guestId: "guest", unitId: "unit-1", checkIn: "2026-11-01", checkOut: "2026-11-03", guests: 1 })).rejects.toThrow("DATES_UNAVAILABLE");
    expect(prismaMock.$queryRaw).toHaveBeenCalled();
    expect(prismaMock.stayBooking.create).not.toHaveBeenCalled();
  });

  it("maps a database overlap conflict to a safe unavailable response", async () => {
    quoteStayMock.mockResolvedValue({ hostUserId: "other-host", checkIn: new Date("2026-11-01Z"), checkOut: new Date("2026-11-02Z"), nights: 1, nightlyPriceSnapshot: "1.00", cleaningFeeSnapshot: "0.00", totalPriceSnapshot: "1.00", currency: "KES" });
    prismaMock.stayBooking.create.mockRejectedValue({ code: "P2002" });
    await expect(createStayHold({ guestId: "g", unitId: "u", checkIn: "2026-11-01", checkOut: "2026-11-02", guests: 1 })).rejects.toThrow("DATES_UNAVAILABLE");
  });

  it("rejects a host trying to book their own stay", async () => {
    quoteStayMock.mockResolvedValue({ hostUserId: "host-1" });
    await expect(createStayHold({ guestId: "host-1", unitId: "unit-1", checkIn: "2026-11-01", checkOut: "2026-11-02", guests: 1 })).rejects.toThrow("CANNOT_BOOK_OWN_STAY");
    expect(prismaMock.stayBooking.create).not.toHaveBeenCalled();
  });

  it("confirms only a verified payment with the exact server total and only once", async () => {
    prismaMock.stayPaymentAttempt.findUnique.mockResolvedValue({ id: "a-1", booking: { id: "b-1", status: "PENDING", paymentReviewRequired: false, holdExpiresAt: new Date(Date.now() + 60_000), totalPriceSnapshot: "210.00" } });
    prismaMock.stayBooking.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    const verifyPayment = vi.fn().mockResolvedValue({ verified: true, status: "PAID", amount: 210 });
    const first = await settleMpesaStayPayment("checkout-1", "0", { amount: 1, verifyPayment });
    const repeated = await settleMpesaStayPayment("checkout-1", "0", { amount: 999, verifyPayment });
    expect(first.settled).toBe(true);
    expect(repeated.alreadyProcessed).toBe(true);
    expect(prismaMock.stayBooking.updateMany).toHaveBeenCalledTimes(2);
    expect(inngestSendMock).toHaveBeenCalledTimes(1);
  });

  it("does not confirm an unverified payment", async () => {
    prismaMock.stayPaymentAttempt.findUnique.mockResolvedValue({ id: "a-1", booking: { id: "b-1", status: "PENDING", paymentReviewRequired: false, holdExpiresAt: new Date("2026-10-20T10:10:00Z"), totalPriceSnapshot: "210.00" } });
    await expect(settleMpesaStayPayment("checkout-1", "0", { verifyPayment: vi.fn().mockResolvedValue({ verified: false, status: "PENDING" }) })).resolves.toMatchObject({ pending: true });
    expect(prismaMock.stayBooking.updateMany).not.toHaveBeenCalled();
  });

  it("marks provider amount mismatches for manual review without confirming", async () => {
    prismaMock.stayPaymentAttempt.findUnique.mockResolvedValue({ id: "a-1", booking: { id: "b-1", status: "PENDING", paymentReviewRequired: false, holdExpiresAt: new Date("2026-10-20T10:10:00Z"), totalPriceSnapshot: "210.00" } });
    prismaMock.stayBooking.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.stayPaymentAttempt.updateMany.mockResolvedValue({ count: 1 });
    await expect(settleMpesaStayPayment("checkout-1", "0", { verifyPayment: vi.fn().mockResolvedValue({ verified: true, status: "PAID", amount: 200 }) })).resolves.toMatchObject({ reviewRequired: true });
    expect(prismaMock.stayBooking.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { paymentReviewRequired: true } }));
    expect(inngestSendMock).not.toHaveBeenCalled();
  });

  it("keeps a late verified payment out of confirmed state and flags manual review", async () => {
    prismaMock.stayPaymentAttempt.findUnique.mockResolvedValue({ id: "a-1", booking: { id: "b-1", status: "EXPIRED", paymentReviewRequired: false, holdExpiresAt: null, totalPriceSnapshot: "210.00" } });
    prismaMock.stayBooking.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.stayPaymentAttempt.updateMany.mockResolvedValue({ count: 1 });
    await expect(settleMpesaStayPayment("checkout-1", "0", { verifyPayment: vi.fn().mockResolvedValue({ verified: true, status: "PAID", amount: 210 }) })).resolves.toMatchObject({ reviewRequired: true });
    expect(prismaMock.stayBooking.updateMany).not.toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "CONFIRMED" }) }));
  });

  it("records a callback that arrives before its provider reference is attached", async () => {
    prismaMock.unmatchedPayment.upsert.mockResolvedValue({ id: "unmatched-1" });
    await recordUnmatchedMpesaPayment({ checkoutId: "checkout-1", merchantRequestId: "merchant-1", resultCode: "0", callbackAmount: 210 });
    expect(prismaMock.unmatchedPayment.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ providerReference: "checkout-1", merchantRequestId: "merchant-1" }) }));
  });

  it("recovers a callback saved before the attempt's provider reference", async () => {
    prismaMock.stayPaymentAttempt.findUnique
      .mockResolvedValueOnce({ id: "a-1" })
      .mockResolvedValueOnce({ id: "a-1", booking: { id: "b-1", status: "PENDING", paymentReviewRequired: false, holdExpiresAt: new Date(Date.now() + 60_000), totalPriceSnapshot: "210.00" } });
    prismaMock.stayBooking.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.stayPaymentAttempt.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.unmatchedPayment.updateMany.mockResolvedValue({ count: 1 });
    await expect(reconcileUnmatchedMpesaPayment("checkout-1", { verifyPayment: vi.fn().mockResolvedValue({ verified: true, status: "PAID", amount: 210 }) }))
      .resolves.toMatchObject({ matched: true, result: { settled: true } });
    expect(prismaMock.unmatchedPayment.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ attemptId: "a-1", matchedAt: expect.any(Date) }) }));
  });

  it("persists the local payment attempt before provider initiation", async () => {
    prismaMock.stayPaymentAttempt.create.mockImplementation(async ({ data }) => ({ id: "attempt-1", ...data }));
    prismaMock.stayBooking.updateMany.mockResolvedValue({ count: 1 });
    const attempt = await createStayPaymentAttempt("booking-1", "MPESA", { paymentDestination: "+254712345678" });
    expect(attempt.reference).toMatch(/^[0-9a-f-]{36}$/i);
    expect(prismaMock.stayPaymentAttempt.create).toHaveBeenCalledWith({ data: expect.objectContaining({ paymentDestination: "+254712345678" }) });
    expect(prismaMock.stayBooking.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { paymentReference: `ATTEMPT:${attempt.reference}` } }));
  });

  it("attaches the provider reference to the pre-created attempt", async () => {
    prismaMock.stayPaymentAttempt.updateMany.mockResolvedValueOnce({ count: 1 });
    prismaMock.stayBooking.updateMany.mockResolvedValue({ count: 1 });
    await attachStayPaymentReference({ bookingId: "booking-1", attemptId: "attempt-1", provider: "MPESA", providerReference: "checkout-1" });
    expect(prismaMock.stayPaymentAttempt.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { providerReference: "checkout-1", status: "PENDING" } }));
  });

  it("verifies PayHero status and matching amount before confirming the stay", async () => {
    prismaMock.stayPaymentAttempt.findFirst.mockResolvedValue({
      id: "attempt-1",
      reference: "attempt-ref",
      providerReference: "provider-ref",
      booking: {
        id: "booking-1",
        status: "PENDING",
        paymentReviewRequired: false,
        holdExpiresAt: new Date("2026-10-20T10:30:00Z"),
        totalPriceSnapshot: "210.00",
        unit: { accommodation: { product: { store: { userId: "host-1" } } } },
      },
    });
    prismaMock.stayBooking.updateMany.mockResolvedValue({ count: 1 });
    const getStatus = vi.fn().mockResolvedValue({
      response: { ExternalReference: "STAY-attempt-ref", reference: "provider-ref", Status: "SUCCESS", Amount: 210 },
    });

    await expect(reconcilePayHeroStayPayment(["STAY-attempt-ref", "provider-ref"], {
      getStatus, now: new Date("2026-10-20T10:12:00Z"),
    })).resolves.toMatchObject({ settled: true });
    expect(getStatus).toHaveBeenCalledWith("provider-ref");
    expect(prismaMock.stayBooking.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: { status: "CONFIRMED", holdExpiresAt: null },
    }));
    expect(prismaMock.stayPaymentAttempt.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: { providerReference: "provider-ref", status: "SUCCEEDED", verifiedAmount: 210, lastCheckedAt: new Date("2026-10-20T10:12:00Z") },
    }));
    expect(prismaMock.sellerLedgerEntry.createMany).toHaveBeenCalledWith(expect.objectContaining({
      data: [expect.objectContaining({ userId: "host-1", referenceType: "STAY_BOOKING", referenceId: "booking-1", metadata: { paymentMethod: "PAYHERO" } })],
    }));
  });

  it("refuses to confirm PayHero status with a mismatched merchant reference", async () => {
    prismaMock.stayPaymentAttempt.findFirst.mockResolvedValue({
      id: "attempt-1",
      reference: "attempt-ref",
      providerReference: "provider-ref",
      booking: { id: "booking-1", status: "PENDING", paymentReviewRequired: false, holdExpiresAt: new Date(Date.now() + 60_000), totalPriceSnapshot: "210.00" },
    });
    await expect(reconcilePayHeroStayPayment(["STAY-attempt-ref", "provider-ref"], {
      getStatus: vi.fn().mockResolvedValue({ response: { ExternalReference: "STAY-other", Status: "SUCCESS", Amount: 210 } }),
    })).rejects.toThrow("PAYHERO_STAY_REFERENCE_MISMATCH");
    expect(prismaMock.stayBooking.updateMany).not.toHaveBeenCalled();
  });

  it("reconciles only a bounded batch of stale pending M-Pesa attempts", async () => {
    prismaMock.stayPaymentAttempt.findMany.mockResolvedValue([{ providerReference: "checkout-1" }]);
    prismaMock.stayPaymentAttempt.findUnique.mockResolvedValue({ id: "a-1", booking: { id: "b-1", status: "PENDING", paymentReviewRequired: false, holdExpiresAt: new Date(Date.now() + 60_000), totalPriceSnapshot: "210.00" } });
    prismaMock.stayPaymentAttempt.updateMany.mockResolvedValue({ count: 1 });
    const verifyPayment = vi.fn().mockResolvedValue({ verified: false, status: "PENDING" });
    await expect(reconcileStaleMpesaStayAttempts({ verifyPayment, now: new Date("2026-10-20T12:00:00Z"), olderThanMs: 180_000, take: 2 }))
      .resolves.toEqual({ checked: 1, hasMore: false });
    expect(prismaMock.stayPaymentAttempt.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 2, where: expect.objectContaining({ provider: "MPESA" }) }));
    expect(verifyPayment).toHaveBeenCalledWith("checkout-1");
  });

  it("expires a declined M-Pesa payment and releases its dates", async () => {
    prismaMock.stayPaymentAttempt.findUnique.mockResolvedValue({ id: "a-1", booking: { id: "b-1", status: "PENDING", paymentReviewRequired: false, holdExpiresAt: new Date("2026-10-20T10:10:00Z"), totalPriceSnapshot: "210.00" } });
    prismaMock.stayBooking.updateMany.mockResolvedValue({ count: 1 });
    await expect(settleMpesaStayPayment("checkout-1", "1032", { verifyPayment: vi.fn().mockResolvedValue({ verified: false, status: "FAILED" }) })).resolves.toMatchObject({ handled: true, failed: true });
    expect(prismaMock.stayBooking.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ id: "b-1", status: "PENDING" }), data: { status: "EXPIRED", holdExpiresAt: null } }));
  });

  it("confirms Pesapal only for the verified matching amount and ignores repeated confirmation", async () => {
    prismaMock.stayBooking.findFirst.mockResolvedValue({ id: "b-1", status: "PENDING", holdExpiresAt: new Date(Date.now() + 60_000), totalPriceSnapshot: "210.00", unit: { accommodation: { product: { store: { userId: "host-1" } } } } });
    prismaMock.stayBooking.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    const getStatus = vi.fn().mockResolvedValue({ status_code: 1, amount: 210 });
    const first = await settlePesapalStayPayment("track-1", { getStatus });
    const repeated = await settlePesapalStayPayment("track-1", { getStatus });
    expect(first.settled).toBe(true);
    expect(repeated.alreadyProcessed).toBe(true);
    expect(inngestSendMock).toHaveBeenCalledTimes(1);
    expect(prismaMock.sellerLedgerEntry.createMany).toHaveBeenCalledWith(expect.objectContaining({
      data: [expect.objectContaining({ userId: "host-1", referenceType: "STAY_BOOKING", referenceId: "b-1", metadata: { paymentMethod: "PESAPAL" } })],
    }));
    expect(prismaMock.sellerLedgerEntry.createMany).toHaveBeenCalledTimes(1);
  });

  it("rejects Pesapal success when the provider omits its amount", async () => {
    prismaMock.stayBooking.findFirst.mockResolvedValue({ id: "b-1", status: "PENDING", holdExpiresAt: new Date(Date.now() + 60_000), totalPriceSnapshot: "210.00" });
    await expect(settlePesapalStayPayment("track-1", { getStatus: vi.fn().mockResolvedValue({ status_code: 1 }) })).rejects.toThrow("PESAPAL_STAY_AMOUNT_MISMATCH");
    expect(prismaMock.stayBooking.updateMany).not.toHaveBeenCalled();
  });

  it("expires unpaid holds in a bounded batch using a conditional update", async () => {
    prismaMock.stayBooking.findMany.mockResolvedValue([{ id: "b-1" }, { id: "b-2" }]);
    prismaMock.stayBooking.updateMany.mockResolvedValue({ count: 2 });
    await expect(expireStayHolds({ now: new Date("2026-10-20T10:10:00Z"), take: 2 })).resolves.toEqual({ expired: 2, hasMore: true });
    expect(prismaMock.stayBooking.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ status: "PENDING", holdExpiresAt: { lte: new Date("2026-10-20T10:10:00Z") } }) }));
  });
});
