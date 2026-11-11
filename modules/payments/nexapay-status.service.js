import prisma from "@/lib/prisma";
import { getNexaPayPaymentStatus } from "@/lib/nexaPay";
import { hashGuestTicketAccessToken } from "@/modules/orders";
import { settleNexaPayOrderWebhook } from "./nexapay-settlement.service.js";

async function findOwnedCheckout(checkoutRequestId, userId, guestAccessToken) {
  const orders = await prisma.order.findMany({
    where: { checkoutRequestId, paymentMethod: "NEXAPAY" },
    select: {
      id: true,
      userId: true,
      guestCheckoutId: true,
      nexaPayReference: true,
      guestCheckout: { select: { tokenHash: true, expiresAt: true } },
    },
  });
  if (orders.length) {
    const userOwnsAll = Boolean(userId) && orders.every((order) => order.userId === userId);
    const guestOwnsAll = Boolean(guestAccessToken) &&
      orders.every((order) =>
        !order.userId &&
        order.guestCheckoutId === orders[0].guestCheckoutId &&
        order.guestCheckout?.tokenHash === hashGuestTicketAccessToken(guestAccessToken) &&
        order.guestCheckout.expiresAt > new Date()
      );
    if (!userOwnsAll && !guestOwnsAll) return null;
    return { accountReference: orders[0].nexaPayReference };
  }

  const stayAttempt = await prisma.stayPaymentAttempt.findUnique({
    where: { providerReference: checkoutRequestId },
    select: { reference: true, booking: { select: { guestId: true } } },
  });
  if (stayAttempt) {
    return stayAttempt.booking.guestId === userId
      ? { accountReference: `STAY-${stayAttempt.reference}` }
      : null;
  }

  const servicePayment = await prisma.serviceBookingPayment.findUnique({
    where: { providerReference: checkoutRequestId },
    select: { payheroReference: true, booking: { select: { buyerId: true } } },
  });
  if (servicePayment) {
    return servicePayment.booking.buyerId === userId
      ? { accountReference: servicePayment.payheroReference }
      : null;
  }

  const contributionOrder = await prisma.contributionOrder.findFirst({
    where: { checkoutRequestId, paymentMethod: "MPESA" },
    select: { id: true, userId: true },
  });
  if (contributionOrder) {
    return contributionOrder.userId === userId
      ? { accountReference: `STUDY-${contributionOrder.id}` }
      : null;
  }

  const vote = await prisma.vote.findUnique({
    where: { checkoutRequestId },
    select: { id: true, userId: true },
  });
  if (vote) {
    return vote.userId === userId
      ? { accountReference: `VOTE-${vote.id}` }
      : null;
  }

  const donation = await prisma.donation.findFirst({
    where: { providerReference: checkoutRequestId, paymentProvider: "mpesa" },
    select: { id: true, donorId: true },
  });
  if (donation) {
    return donation.donorId === userId
      ? { accountReference: `FUND-${donation.id}` }
      : null;
  }

  return null;
}

export async function reconcileNexaPayPaymentStatus({ checkoutRequestId, userId, guestAccessToken }) {
  const checkoutId = typeof checkoutRequestId === "string" ? checkoutRequestId.trim() : "";
  if (!checkoutId) throw Object.assign(new Error("CHECKOUT_REQUEST_ID_REQUIRED"), { status: 400 });

  const checkout = await findOwnedCheckout(checkoutId, userId, guestAccessToken);
  if (!checkout?.accountReference) throw Object.assign(new Error("PAYMENT_NOT_FOUND"), { status: 404 });

  const payment = await getNexaPayPaymentStatus(checkoutId);
  const responseCheckoutId = payment.checkoutRequestId;
  if (responseCheckoutId && String(responseCheckoutId) !== checkoutId) {
    throw Object.assign(new Error("NEXAPAY_CHECKOUT_REFERENCE_MISMATCH"), { status: 502 });
  }

  const status = payment.status.trim().toLowerCase();
  if (status === "pending") return { status: "pending", settled: false };
  if (!["completed", "failed", "cancelled"].includes(status)) {
    return { status, settled: false };
  }

  const payload = {
    event: status === "completed" ? "payment.completed" : "payment.failed",
    data: {
      ...payment,
      checkoutRequestId: checkoutId,
      accountReference: checkout.accountReference,
      status: status === "cancelled" ? "failed" : status,
      mpesaReceiptNumber: payment.mpesaReceiptNumber,
    },
  };
  const settlement = await settleNexaPayOrderWebhook(payload);
  return { status, ...settlement };
}
