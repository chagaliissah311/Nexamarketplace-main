// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
const tx = vi.hoisted(() => ({
  $queryRaw: vi.fn(),
  serviceBooking: { findFirst: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
  serviceBookingPayment: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn(), count: vi.fn() },
  serviceBookingPaymentReview: { create: vi.fn() },
  vendorBalance: { upsert: vi.fn() }, sellerLedgerEntry: { createMany: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ default: { $transaction: (fn) => fn(tx) } }));
import { reserveServiceBookingPayment, resolveServiceBookingPaymentReview, settleServiceBookingPayment, transitionServiceBooking } from "./service-bookings.repository.js";

describe("installment settlement", () => {
  const payment = { id: "payment", bookingId: "booking", type: "DEPOSIT", status: "PROCESSING", amount: 500, booking: { sellerId: "seller" } };
  beforeEach(() => {
    vi.resetAllMocks();
    tx.serviceBookingPayment.findFirst.mockResolvedValueOnce(payment).mockResolvedValue(null);
    tx.serviceBookingPayment.findUnique.mockResolvedValue(payment);
    tx.serviceBookingPayment.updateMany.mockResolvedValue({ count: 1 });
    tx.serviceBooking.findUnique.mockResolvedValue({ status: "DEPOSIT_PENDING" });
    tx.serviceBooking.updateMany.mockResolvedValue({ count: 1 });
  });
  it("confirms the booking and credits only the deposit", async () => {
    expect(await settleServiceBookingPayment(["SBP-1"], 500, "receipt", "phone")).toMatchObject({ settled: true, paymentType: "DEPOSIT" });
    expect(tx.serviceBooking.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { status: "CONFIRMED" } }));
    expect(tx.vendorBalance.upsert).toHaveBeenCalledWith(expect.objectContaining({ update: { balance: { increment: 500 } } }));
    expect(tx.$queryRaw).toHaveBeenCalled();
  });
  it.each([null, undefined, 0, 499, 501, NaN])("rejects missing or incorrect amounts (%s)", async (amount) => {
    expect(await settleServiceBookingPayment(["SBP-1"], amount, "receipt")).toMatchObject({ amountMismatch: true });
    expect(tx.vendorBalance.upsert).not.toHaveBeenCalled();
  });
  it("requires a receipt", async () => {
    expect(await settleServiceBookingPayment(["SBP-1"], 500)).toMatchObject({ missingReceipt: true });
    expect(tx.vendorBalance.upsert).not.toHaveBeenCalled();
  });
  it("stores the M-Pesa receipt separately and converts numeric callback phones to text", async () => {
    await settleServiceBookingPayment(["SBP-PH-balance"], 500, " UIR1234567 ", 254712345678);
    expect(tx.serviceBookingPayment.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: "COMPLETED", providerReceipt: "UIR1234567", providerPhone: "254712345678" }),
    }));
  });
  it("does not settle a blank receipt", async () => {
    expect(await settleServiceBookingPayment(["SBP-1"], 500, "  ")).toMatchObject({ missingReceipt: true });
    expect(tx.vendorBalance.upsert).not.toHaveBeenCalled();
  });
  it("does not credit duplicate callbacks", async () => {
    tx.serviceBookingPayment.findUnique.mockResolvedValue({ ...payment, status: "COMPLETED" });
    expect(await settleServiceBookingPayment(["SBP-1"], 500, "receipt")).toMatchObject({ alreadyPaid: true });
    expect(tx.vendorBalance.upsert).not.toHaveBeenCalled();
  });
  it("retains late payments for review after a dispute", async () => {
    tx.serviceBooking.findUnique.mockResolvedValue({ status: "DISPUTED" });
    expect(await settleServiceBookingPayment(["SBP-1"], 500, "receipt")).toMatchObject({ requiresReview: true });
    expect(tx.serviceBookingPayment.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "REQUIRES_REVIEW", providerReceipt: "receipt" }) }));
    expect(tx.vendorBalance.upsert).not.toHaveBeenCalled();
  });
  it("completes only when the balance is paid", async () => {
    tx.serviceBookingPayment.findFirst.mockReset().mockResolvedValueOnce({ ...payment, type: "BALANCE" }).mockResolvedValue(null);
    tx.serviceBooking.findUnique.mockResolvedValue({ status: "BALANCE_PENDING" });
    await settleServiceBookingPayment(["SBP-1"], 500, "receipt");
    expect(tx.serviceBooking.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { status: "COMPLETED", completedAt: expect.any(Date) } }));
  });
  it("prevents cancellation while a payment is processing", async () => {
    tx.serviceBookingPayment.count.mockResolvedValue(1);
    await expect(transitionServiceBooking("booking", "DEPOSIT_PENDING", { status: "CANCELLED" })).rejects.toThrow("PAYMENT_REQUIRES_RESOLUTION");
    expect(tx.serviceBooking.updateMany).not.toHaveBeenCalled();
  });
  it("rejects a second payment reservation before sending another prompt", async () => {
    tx.serviceBooking.findFirst.mockResolvedValue({ status: "DEPOSIT_PENDING", depositAmount: 500 });
    await expect(reserveServiceBookingPayment({ bookingId: "booking", buyerId: "buyer", type: "DEPOSIT", reference: "new", now: new Date() })).rejects.toThrow("PAYMENT_ALREADY_PROCESSING");
    expect(tx.serviceBookingPayment.create).not.toHaveBeenCalled();
  });
  it("requires a verified deposit before collecting a balance", async () => {
    tx.serviceBooking.findFirst.mockResolvedValue({ status: "BALANCE_PENDING", workAcceptedAt: new Date() });
    tx.serviceBookingPayment.findFirst.mockReset().mockResolvedValue(null);
    await expect(reserveServiceBookingPayment({ bookingId: "booking", buyerId: "buyer", type: "BALANCE", reference: "new", now: new Date() })).rejects.toThrow("PAYMENT_NOT_DUE");
  });

  describe("admin payment review", () => {
    const reviewPayment = {
      id: "payment", bookingId: "booking", type: "DEPOSIT", amount: 500,
      status: "REQUIRES_REVIEW", providerReceipt: "receipt", paidAt: new Date(),
      booking: { id: "booking", status: "DEPOSIT_PENDING", sellerId: "seller" }, review: null,
    };
    beforeEach(() => {
      tx.serviceBookingPayment.findUnique.mockReset()
        .mockResolvedValueOnce({ bookingId: "booking" })
        .mockResolvedValueOnce(reviewPayment);
      tx.serviceBookingPayment.findFirst.mockReset().mockResolvedValue(null);
      tx.serviceBookingPayment.updateMany.mockResolvedValue({ count: 1 });
      tx.serviceBookingPaymentReview.create.mockResolvedValue({ id: "review" });
      tx.sellerLedgerEntry.createMany.mockResolvedValue({ count: 1 });
    });

    it("credits a verified reviewed deposit once and confirms the booking", async () => {
      const result = await resolveServiceBookingPaymentReview({ paymentId: "payment", adminId: "admin", action: "CREDIT_SELLER", note: "Provider receipt verified" });
      expect(result).toMatchObject({ paymentId: "payment", action: "CREDIT_SELLER" });
      expect(tx.serviceBookingPayment.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { status: "COMPLETED" } }));
      expect(tx.serviceBooking.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { status: "CONFIRMED" } }));
      expect(tx.sellerLedgerEntry.createMany).toHaveBeenCalled();
      expect(tx.vendorBalance.upsert).toHaveBeenCalled();
      expect(tx.serviceBookingPaymentReview.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ adminId: "admin", action: "CREDIT_SELLER" }) }));
    });

    it("does not credit a second active attempt for the installment", async () => {
      tx.serviceBookingPayment.findFirst.mockResolvedValue({ id: "other-payment", status: "COMPLETED" });
      await expect(resolveServiceBookingPaymentReview({ paymentId: "payment", adminId: "admin", action: "CREDIT_SELLER", note: "Verified" })).rejects.toThrow("INSTALLMENT_HAS_OTHER_ACTIVE_PAYMENT");
      expect(tx.serviceBookingPayment.updateMany).not.toHaveBeenCalled();
      expect(tx.vendorBalance.upsert).not.toHaveBeenCalled();
    });

    it("records an externally completed refund without seller credit", async () => {
      await resolveServiceBookingPaymentReview({ paymentId: "payment", adminId: "admin", action: "REFUND_CONFIRMED", note: "Refund sent to buyer", refundReference: "refund-123" });
      expect(tx.serviceBookingPayment.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { status: "REFUNDED" } }));
      expect(tx.vendorBalance.upsert).not.toHaveBeenCalled();
      expect(tx.serviceBookingPaymentReview.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ refundReference: "refund-123" }) }));
    });
  });
});
