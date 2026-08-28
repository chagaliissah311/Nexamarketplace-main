import prisma from "@/lib/prisma";
import { getPesapalTransactionStatus } from "@/lib/pesapal";
import logger from "@/lib/logger";

const log = logger.child({ module: "pesapalSettlement" });

function nextOrderStatus(status) {
  if (status === "ORDER_PLACED") return "CONFIRMED";
  if (status === "BOOKING_REQUESTED") return "VIEWING_SCHEDULED";
  if (status === "VIEWING_SCHEDULED") return "CONFIRMED";
  if (status === "VIEWING_COMPLETED") return "CONFIRMED";
  if (status === "REQUIRES_REVIEW") return "CONFIRMED";
  return status;
}

export async function settlePesapalPayment(trackingId) {
  const providerResult = await getPesapalTransactionStatus(trackingId);
  const statusCode = String(providerResult.status_code ?? providerResult.statusCode ?? "");
  if (statusCode !== "1") {
    return { settled: false, statusCode, providerResult };
  }

  const orders = await prisma.order.findMany({
    where: { pesapalTrackingId: trackingId, paymentMethod: "PESAPAL" },
    include: { orderItems: true },
    orderBy: { createdAt: "asc" },
  });
  if (orders.length === 0) return { settled: false, reason: "Order not found", providerResult };

  const expectedAmount = orders.reduce((sum, order) => sum + Number(order.total), 0);
  const receivedAmount = Number(providerResult.amount);
  if (!Number.isFinite(receivedAmount) || Math.abs(receivedAmount - expectedAmount) > 0.01) {
    log.error({ trackingId, expectedAmount, receivedAmount }, "Pesapal amount mismatch");
    return { settled: false, reason: "Amount mismatch", providerResult };
  }

  const now = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const pendingOrders = await tx.order.findMany({
      where: { id: { in: orders.map((order) => order.id) }, isPaid: false },
      include: { orderItems: true, store: { select: { userId: true } } },
    });
    if (pendingOrders.length === 0) {
      // Repair orders that were paid after an earlier false-positive capacity
      // review. Provider status and amount have already been verified above.
      await tx.order.updateMany({
        where: { id: { in: orders.map((order) => order.id) }, isPaid: true, status: "REQUIRES_REVIEW" },
        data: { status: "CONFIRMED", paymentExpiresAt: null },
      });
      return { alreadyPaid: true, orderIds: orders.map((order) => order.id) };
    }

    const quantities = new Map();
    for (const order of pendingOrders) {
      for (const item of order.orderItems) {
        quantities.set(item.productId, (quantities.get(item.productId) || 0) + item.quantity);
      }
    }
    for (const productId of [...quantities.keys()].sort()) {
      const rows = await tx.$queryRaw`
        SELECT "type", "category", "ticketsSold", "maxCapacity" FROM "Product"
        WHERE "id" = ${productId} FOR UPDATE
      `;
      const product = rows[0];
      const isCapacityLimitedEvent = product?.type === "IN_PERSON_SESSION" &&
        product?.category !== "KENYAN_RENTAL_HOUSES" &&
        Number(product.maxCapacity) > 0;
      if (isCapacityLimitedEvent &&
          Number(product.ticketsSold || 0) + quantities.get(productId) > Number(product.maxCapacity)) {
        await tx.order.updateMany({
          where: { id: { in: pendingOrders.map((order) => order.id) } },
          data: { status: "REQUIRES_REVIEW" },
        });
        return { capacityExceeded: true, orderIds: pendingOrders.map((order) => order.id) };
      }
    }

    await tx.order.updateMany({
      where: { id: { in: pendingOrders.map((order) => order.id) } },
      data: {
        isPaid: true,
        paymentExpiresAt: null,
        generatedAt: now,
      },
    });

    for (const order of pendingOrders) {
      await tx.order.update({ where: { id: order.id }, data: { status: nextOrderStatus(order.status) } });
      if (order.store?.userId) {
        await tx.vendorBalance.upsert({
          where: { userId: order.store.userId },
          create: { userId: order.store.userId, balance: order.total, heldAmount: 0 },
          update: { balance: { increment: order.total } },
        });
      }
      for (const item of order.orderItems) {
        const product = await tx.product.findUnique({ where: { id: item.productId }, select: { type: true, category: true } });
        if (product?.type === "IN_PERSON_SESSION" && product.category !== "KENYAN_RENTAL_HOUSES") {
          await tx.product.update({ where: { id: item.productId }, data: { ticketsSold: { increment: item.quantity } } });
        }
      }
    }
    return { orderIds: pendingOrders.map((order) => order.id) };
  });

  return { settled: !result.capacityExceeded, ...result, providerResult };
}
