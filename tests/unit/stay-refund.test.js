import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock, quoteStayMock, inngestSendMock } = vi.hoisted(() => ({
  prismaMock: {
    stayBooking: { findUnique: vi.fn(), updateMany: vi.fn() },
    refundRecord: { create: vi.fn(), findMany: vi.fn(), updateMany: vi.fn(), findUnique: vi.fn() },
    $queryRaw: vi.fn(),
    $transaction: vi.fn(),
  },
  quoteStayMock: vi.fn(),
  inngestSendMock: vi.fn(),
}));

vi.mock("@/lib/prisma.js", () => ({ default: prismaMock }));
vi.mock("@/modules/stays/stay-inventory.service.js", () => ({ quoteStay: quoteStayMock }));
vi.mock("@/inngest/client", () => ({ inngest: { send: inngestSendMock } }));
vi.mock("@/lib/fundraisingEmail", () => ({ sendFundraisingEmail: vi.fn() }));

import { cancelStayBooking, listRequiredStayRefunds, markStayRefundCompleted } from "@/modules/stays/stay-booking.service.js";
import { getStayCancellationDeadline, isDateWithinStay, isStayCancellationWithinPolicy, stayRefundAmountFromSnapshot } from "@/modules/stays/stay-refund-policy.js";

const bookingFixture = (overrides = {}) => ({
  id: "booking-1",
  guestId: "guest-1",
  unitId: "unit-1",
  checkIn: new Date("2026-12-10T00:00:00.000Z"),
  checkOut: new Date("2026-12-12T00:00:00.000Z"),
  status: "CONFIRMED",
  totalPriceSnapshot: "210.00",
  cancellationPolicySnapshot: "FLEXIBLE",
  paymentReviewRequired: false,
  paymentAttempts: [{ status: "SUCCEEDED" }],
  refundRecord: null,
  unit: { accommodation: { timezone: "Africa/Juba", checkInTime: "15:00", product: { store: { userId: "host-1" } } } },
  ...overrides,
});

describe("stay cancellation refund policy", () => {
  it("uses a strict half-open check-in boundary for FLEXIBLE", () => {
    const checkIn = new Date("2026-12-10T00:00:00.000Z");
    expect(getStayCancellationDeadline({ checkIn, checkInTime: "15:00", timeZone: "Africa/Juba", policy: "FLEXIBLE" }))
      .toEqual(new Date("2026-12-10T13:00:00.000Z"));
    expect(isStayCancellationWithinPolicy({ checkIn, checkInTime: "15:00", timeZone: "Africa/Juba", policy: "FLEXIBLE", now: new Date("2026-12-10T12:59:59.999Z") })).toBe(true);
    expect(isStayCancellationWithinPolicy({ checkIn, checkInTime: "15:00", timeZone: "Africa/Juba", policy: "FLEXIBLE", now: new Date("2026-12-10T13:00:00.000Z") })).toBe(false);
  });

  it("allows MODERATE exactly at the local five-day cutoff hour", () => {
    const args = { checkIn: new Date("2026-12-10T00:00:00.000Z"), checkInTime: "15:00", timeZone: "Africa/Juba", policy: "MODERATE" };
    const deadline = new Date("2026-12-05T13:00:00.000Z");
    expect(getStayCancellationDeadline(args)).toEqual(deadline);
    expect(isStayCancellationWithinPolicy({ ...args, now: deadline })).toBe(true);
    expect(isStayCancellationWithinPolicy({ ...args, now: new Date(deadline.getTime() + 1) })).toBe(false);
  });

  it("allows STRICT exactly at the local fourteen-day cutoff hour", () => {
    const args = { checkIn: new Date("2026-12-10T00:00:00.000Z"), checkInTime: "15:00", timeZone: "Africa/Juba", policy: "STRICT" };
    const deadline = new Date("2026-11-26T13:00:00.000Z");
    expect(getStayCancellationDeadline(args)).toEqual(deadline);
    expect(isStayCancellationWithinPolicy({ ...args, now: deadline })).toBe(true);
    expect(isStayCancellationWithinPolicy({ ...args, now: new Date(deadline.getTime() + 1) })).toBe(false);
  });

  it("subtracts calendar days in the accommodation timezone across a DST change", () => {
    const args = { checkIn: new Date("2026-03-20T00:00:00.000Z"), checkInTime: "15:00", timeZone: "America/New_York", policy: "STRICT" };
    const deadline = new Date("2026-03-06T20:00:00.000Z");
    expect(getStayCancellationDeadline(args)).toEqual(deadline);
    expect(isStayCancellationWithinPolicy({ ...args, now: deadline })).toBe(true);
  });

  it("resolves a check-in wall time skipped by the timezone's spring DST jump", () => {
    expect(getStayCancellationDeadline({
      checkIn: new Date("2026-03-08T00:00:00.000Z"),
      checkInTime: "02:30",
      timeZone: "America/New_York",
      policy: "FLEXIBLE",
    })).toEqual(new Date("2026-03-08T07:00:00.000Z"));
  });

  it("uses half-open stay date membership and the stored total snapshot", () => {
    expect(isDateWithinStay("2026-12-10", "2026-12-12", "2026-12-10")).toBe(true);
    expect(isDateWithinStay("2026-12-10", "2026-12-12", "2026-12-11")).toBe(true);
    expect(isDateWithinStay("2026-12-10", "2026-12-12", "2026-12-12")).toBe(false);
    expect(stayRefundAmountFromSnapshot("210.50")).toBe("210.50");
    expect(() => stayRefundAmountFromSnapshot("-1.00")).toThrow("INVALID_STAY_PRICE_SNAPSHOT");
  });
});

describe("stay cancellation and manual refund records", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.$queryRaw.mockResolvedValue([{ id: "booking-1" }]);
    prismaMock.$transaction.mockImplementation((callback) => callback(prismaMock));
    prismaMock.stayBooking.updateMany.mockResolvedValue({ count: 1 });
  });

  it("cancels an unpaid booking without creating a refund", async () => {
    prismaMock.stayBooking.findUnique.mockResolvedValue(bookingFixture({ status: "PENDING", paymentAttempts: [] }));
    await expect(cancelStayBooking({ bookingId: "booking-1", userId: "guest-1" })).resolves.toMatchObject({ cancelled: true, refundRecord: null });
    expect(prismaMock.stayBooking.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { status: "CANCELLED", holdExpiresAt: null } }));
    expect(prismaMock.refundRecord.create).not.toHaveBeenCalled();
  });

  it("cancels a paid booking and creates its required refund inside the same transaction", async () => {
    prismaMock.stayBooking.findUnique.mockResolvedValue(bookingFixture());
    prismaMock.refundRecord.create.mockResolvedValue({ id: "refund-1", status: "REQUIRED", amount: "210.00" });
    const result = await cancelStayBooking({ bookingId: "booking-1", userId: "guest-1", now: new Date("2026-12-01T00:00:00.000Z") });
    expect(result).toMatchObject({ cancelled: true, refundRecord: { id: "refund-1", status: "REQUIRED" } });
    expect(prismaMock.refundRecord.create).toHaveBeenCalledWith({ data: expect.objectContaining({ bookingId: "booking-1", amount: "210.00", status: "REQUIRED" }) });
  });

  it("does not release a pending booking while its provider payment is unresolved", async () => {
    prismaMock.stayBooking.findUnique.mockResolvedValue(bookingFixture({ status: "PENDING", paymentAttempts: [{ status: "PENDING" }] }));
    await expect(cancelStayBooking({ bookingId: "booking-1", userId: "guest-1" })).rejects.toThrow("PAYMENT_STATUS_UNRESOLVED");
    expect(prismaMock.stayBooking.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.refundRecord.create).not.toHaveBeenCalled();
  });

  it("rejects an invalid or empty half-open stay interval before cancelling", async () => {
    prismaMock.stayBooking.findUnique.mockResolvedValue(bookingFixture({ checkOut: new Date("2026-12-10T00:00:00.000Z") }));
    await expect(cancelStayBooking({ bookingId: "booking-1", userId: "guest-1" })).rejects.toThrow("INVALID_STAY_DATE_RANGE");
    expect(prismaMock.stayBooking.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.refundRecord.create).not.toHaveBeenCalled();
  });

  it("rejects a cancellation request from a user who is neither guest nor host", async () => {
    prismaMock.stayBooking.findUnique.mockResolvedValue(bookingFixture());
    await expect(cancelStayBooking({ bookingId: "booking-1", userId: "other-user" })).rejects.toThrow("FORBIDDEN");
    expect(prismaMock.stayBooking.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.refundRecord.create).not.toHaveBeenCalled();
  });

  it("does not cancel a guest booking after the stored strict cutoff", async () => {
    prismaMock.stayBooking.findUnique.mockResolvedValue(bookingFixture({ cancellationPolicySnapshot: "STRICT" }));
    await expect(cancelStayBooking({ bookingId: "booking-1", userId: "guest-1", now: new Date("2026-12-01T00:00:00.000Z") }))
      .rejects.toThrow("CANCELLATION_WINDOW_CLOSED");
    expect(prismaMock.stayBooking.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.refundRecord.create).not.toHaveBeenCalled();
  });

  it("fully refunds a host-cancelled paid booking even when the guest cutoff passed", async () => {
    prismaMock.stayBooking.findUnique.mockResolvedValue(bookingFixture({ cancellationPolicySnapshot: "STRICT" }));
    prismaMock.refundRecord.create.mockResolvedValue({ id: "refund-1", status: "REQUIRED", amount: "210.00" });
    const result = await cancelStayBooking({ bookingId: "booking-1", userId: "host-1", now: new Date("2026-12-01T00:00:00.000Z") });
    expect(result.refundRecord).toMatchObject({ id: "refund-1", status: "REQUIRED" });
    expect(prismaMock.refundRecord.create).toHaveBeenCalledWith({ data: expect.objectContaining({ amount: "210.00", reason: "Host cancellation; full refund under STRICT policy" }) });
  });

  it("makes a repeated cancellation idempotent and does not create a second refund", async () => {
    const existingRefund = { id: "refund-1", status: "REQUIRED", amount: "210.00" };
    prismaMock.stayBooking.findUnique
      .mockResolvedValueOnce(bookingFixture())
      .mockResolvedValueOnce(bookingFixture({ status: "CANCELLED", refundRecord: existingRefund }));
    prismaMock.refundRecord.create.mockResolvedValue(existingRefund);
    await cancelStayBooking({ bookingId: "booking-1", userId: "guest-1", now: new Date("2026-12-01T00:00:00.000Z") });
    await expect(cancelStayBooking({ bookingId: "booking-1", userId: "guest-1" })).resolves.toMatchObject({ cancelled: false, alreadyCancelled: true, refundRecord: existingRefund });
    expect(prismaMock.refundRecord.create).toHaveBeenCalledTimes(1);
    expect(prismaMock.stayBooking.updateMany).toHaveBeenCalledTimes(1);
  });

  it("records an admin's manual provider refund reference and note", async () => {
    const processedAt = new Date("2026-12-01T12:00:00.000Z");
    prismaMock.refundRecord.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.refundRecord.findUnique.mockResolvedValue({ id: "refund-1", status: "COMPLETED", providerReference: "M-PESA-REF-1" });
    await expect(markStayRefundCompleted({ refundId: "refund-1", providerReference: " M-PESA-REF-1 ", note: "Verified refund receipt with guest", adminId: "admin-1", now: processedAt }))
      .resolves.toMatchObject({ status: "COMPLETED", providerReference: "M-PESA-REF-1" });
    expect(prismaMock.refundRecord.updateMany).toHaveBeenCalledWith({
      where: { id: "refund-1", status: "REQUIRED" },
      data: { status: "COMPLETED", providerReference: "M-PESA-REF-1", adminNote: "Verified refund receipt with guest", processedById: "admin-1", processedAt },
    });
  });

  it("returns only a bounded REQUIRED refund queue", async () => {
    prismaMock.refundRecord.findMany.mockResolvedValue([]);
    await listRequiredStayRefunds({ take: 500 });
    expect(prismaMock.refundRecord.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { status: "REQUIRED" }, take: 100 }));
  });
});
