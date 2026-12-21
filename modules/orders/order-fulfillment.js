import { inngest } from '@/inngest/client';
import prisma from "@/lib/prisma";
import { createPurchaseEntitlements } from "@/modules/entertainment/index.js";
import { isCancelledTicketOrder, lockTicketOrderEvents } from "@/modules/ambassadors/index.js";

export async function queueOrderFulfillment(orderIds) {
  const uniqueOrderIds = [...new Set((Array.isArray(orderIds) ? orderIds : [orderIds]).filter(Boolean))];

  if (!uniqueOrderIds.length) {
    return { queued: false, orderIds: [] };
  }

  const result = await inngest.send({
    name: 'order/payment.confirmed',
    data: { orderIds: uniqueOrderIds },
  });

  return {
    queued: true,
    orderIds: uniqueOrderIds,
    ids: result?.ids || [],
  };
}

export async function fulfillPaidOrder(orderId) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      orderItems: {
        include: {
          bundles: true,
          product: { include: { event: { select: { id: true, status: true } } } },
        },
      },
    },
  });
  if (!order || !order.isPaid || ["CANCELLED", "EXPIRED", "REFUNDED", "DISPUTED", "REQUIRES_REVIEW"].includes(order.status)) return [];

  let shouldReturnTickets = false;
  try {
    await prisma.$transaction(async (tx) => {
    const eventStatuses = await lockTicketOrderEvents(tx, [order]);
    await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
    const currentOrder = await tx.order.findUnique({
      where: { id: orderId },
      include: {
        orderItems: {
          include: {
            bundles: true,
            product: { include: { event: { select: { id: true, status: true } } } },
          },
        },
      },
    });
    if (
      !currentOrder ||
      !currentOrder.isPaid ||
      ["CANCELLED", "EXPIRED", "REFUNDED", "DISPUTED", "REQUIRES_REVIEW"].includes(currentOrder.status) ||
      isCancelledTicketOrder(currentOrder, eventStatuses)
    ) return;

    for (const item of currentOrder.orderItems) {
      if (!item.product) continue;
      await createPurchaseEntitlements({
        userId: currentOrder.userId,
        orderId,
        product: item.product,
        quantity: item.quantity,
        ticketTierId: item.ticketTierId,
        attendeeData: item.attendeeData,
        bundles: item.bundles,
        db: tx,
        sendEmail: false,
        capacityReserved: Boolean(item.ticketTierId),
      });
    }
    shouldReturnTickets = true;
    });
  } catch (error) {
    if (["GROUP_BUNDLE_PARTIAL_ISSUANCE", "GROUP_BUNDLE_RECORDS_MISSING", "GROUP_BUNDLE_NOT_PAID"].includes(error?.message)) {
      await prisma.order.updateMany({
        where: { id: orderId, isPaid: true, status: { notIn: ["CANCELLED", "REFUNDED"] } },
        data: { status: "REQUIRES_REVIEW" },
      });
    }
    throw error;
  }

  if (!shouldReturnTickets) return [];
  return prisma.ticket.findMany({
    where: { orderId, status: "ACTIVE" },
    include: { event: true, tier: true, user: true, order: { select: { guestCheckoutId: true } } },
  });
}

const orderFulfillment = { fulfillPaidOrder, queueOrderFulfillment };
export default orderFulfillment;
