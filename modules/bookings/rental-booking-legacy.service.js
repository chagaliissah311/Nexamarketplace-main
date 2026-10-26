// Compatibility booking operations pending consolidation into bookings.service.js.
import prisma from "@/lib/prisma";
import { recordRefundDebit } from "@/modules/earnings";
import { adjustCommissionForRefund, lockTicketOrderEvents } from "@/modules/ambassadors/index.js";

export async function findRental(rentalId) {
  return prisma.product.findUnique({
    where: { id: rentalId },
    select: { id: true, name: true, storeId: true, viewingFee: true, isAvailable: true, category: true },
  });
}

export async function findStore(storeId) {
  return prisma.store.findUnique({
    where: { id: storeId },
    select: { id: true, userId: true },
  });
}

export async function createViewingRequest(userId, rentalId, phone, preferredDate, notes, paymentMethod = "PAYHERO") {
  if (paymentMethod !== 'PAYHERO') throw new Error("Unsupported payment method");
  const rental = await findRental(rentalId);
  if (!rental || rental.category !== "KENYAN_RENTAL_HOUSES") throw new Error("Rental not found");
  if (!rental.isAvailable) throw new Error("This rental is not available for viewing");

  const store = await findStore(rental.storeId);
  if (!store || store.userId === userId) throw new Error("You cannot book your own property");

  const activeBooking = await prisma.order.findFirst({
    where: {
      userId,
      status: { in: ["BOOKING_REQUESTED", "VIEWING_SCHEDULED", "VIEWING_COMPLETED", "CONFIRMED"] },
      orderItems: { some: { productId: rentalId } },
    },
    include: { bookingSlots: true },
  });

  if (activeBooking) {
    const activeStatus = activeBooking.status;
    const activeSlot = activeBooking.bookingSlots?.[0];
    const hasOverlap = activeSlot && preferredDate && new Date(preferredDate).getTime() <= new Date(activeSlot.endDate).getTime() && new Date(preferredDate).getTime() >= new Date(activeSlot.startDate).getTime();
    if (hasOverlap || !preferredDate) {
      throw new Error("You already have an active viewing request for this property");
    }
  }

  const viewingFee = Number(rental.viewingFee || 200);
  const startDate = preferredDate ? new Date(preferredDate) : new Date();
  const endDate = new Date(startDate.getTime() + 60 * 60 * 1000);

  const order = await prisma.$transaction(async (tx) => {
    const createdOrder = await tx.order.create({
      data: {
        userId,
        storeId: rental.storeId,
        total: viewingFee,
        status: "BOOKING_REQUESTED",
        paymentMethod,
        paymentPhone: phone,
        mpesaPhone: phone,
        paymentInitiatedAt: null,
        paymentExpiresAt: null,
        orderItems: { create: { productId: rental.id, quantity: 1, price: viewingFee } },
      },
      include: { orderItems: true },
    });

    await tx.bookingSlot.create({
      data: {
        productId: rental.id,
        orderId: createdOrder.id,
        buyerId: userId,
        startDate,
        endDate,
        status: "PENDING",
        note: notes || `Viewing request for ${rental.name}`,
      },
    });

    return createdOrder;
  });

  return { order, viewingFee };
}

export async function attachCheckoutRequestId(orderId, checkoutRequestId) {
  return prisma.order.update({
    where: { id: orderId },
    data: { checkoutRequestId: checkoutRequestId || null },
  });
}

export async function cancelOrder(orderId) {
  return prisma.order.update({
    where: { id: orderId },
    data: { status: "CANCELLED" },
  });
}

export async function cancelOrderWithRefund(orderId, reason = "Buyer cancelled") {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: {
        refunds: true,
        bookingSlots: true,
        orderItems: { include: { product: { include: { event: { select: { id: true, status: true } } } } } },
        tickets: true,
      },
    });

    if (!order) throw new Error("Order not found");
    if (["CANCELLED", "REFUNDED", "COMPLETED"].includes(order.status)) {
      throw new Error(`Order cannot be cancelled from status: ${order.status}`);
    }
    await lockTicketOrderEvents(tx, [order]);
    const currentOrder = await tx.order.findUnique({ where: { id: orderId }, select: { status: true } });
    if (["CANCELLED", "REFUNDED", "COMPLETED"].includes(currentOrder?.status)) {
      throw new Error(`Order cannot be cancelled from status: ${currentOrder.status}`);
    }

    await tx.order.update({
      where: { id: orderId },
      data: { status: "CANCELLED" },
    });

    await tx.bookingSlot.updateMany({
      where: { orderId, status: { not: "CANCELLED" } },
      data: { status: "CANCELLED" },
    });

    for (const ticket of order.tickets) {
      if (ticket.status === "CANCELLED") continue;
      await tx.ticket.update({ where: { id: ticket.id }, data: { status: "CANCELLED" } });
      await tx.eventTicketTier.update({ where: { id: ticket.tierId }, data: { soldCount: { decrement: 1 } } });
      await tx.eventAuditLog.create({ data: { eventId: ticket.eventId, ticketId: ticket.id, actorId: order.userId, action: "TICKET_CANCELLED", details: { orderId, reason } } });
    }
    for (const item of order.orderItems) if (item.product?.type === "IN_PERSON_SESSION" && Number(item.product.ticketsSold || 0) > 0) await tx.product.update({ where: { id: item.productId }, data: { ticketsSold: { decrement: item.quantity } } });

    if (order.isPaid) {
      let refund = order.refunds.find((candidate) => ["PENDING", "PROCESSING"].includes(candidate.status));
      if (!refund) {
        refund = await tx.refund.create({
          data: {
            orderId,
            userId: order.userId,
            amount: order.total,
            reason,
            status: "PENDING",
          },
        });
      }
      await recordRefundDebit(tx, refund);
      await adjustCommissionForRefund(tx, { order, refund, actorId: order.userId, reason });
    }

    return order;
  });
}

export async function findActiveBookingForUserProduct(userId, productId, excludeOrderId = null) {
  const where = {
    userId,
    status: { in: ["BOOKING_REQUESTED", "VIEWING_SCHEDULED", "VIEWING_COMPLETED", "CONFIRMED"] },
    orderItems: { some: { productId } },
  };
  if (excludeOrderId) {
    where.id = { not: excludeOrderId };
  }
  return prisma.order.findFirst({
    where,
    include: { bookingSlots: true },
  });
}
