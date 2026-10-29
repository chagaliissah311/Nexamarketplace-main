import prisma from "@/lib/prisma";

export function findOrderById(id, options = {}) { return prisma.order.findUnique({ where: { id }, ...options }); }
export function updateOrder(id, data) { return prisma.order.update({ where: { id }, data }); }
export function runOrderTransaction(work) { return prisma.$transaction(work); }
export function findPurchasedProduct(userId, productId) {
  return prisma.orderItem.findFirst({
    where: { productId, order: { userId, status: { in: ["CONFIRMED", "COMPLETED"] } } },
    select: { id: true },
  });
}

export function findOrderForCancellation(id) {
  return prisma.order.findUnique({
    where: { id },
    include: { store: { select: { userId: true, name: true } }, tickets: { include: { event: { select: { startsAt: true, allowCancellation: true, refundPolicy: true } } } } },
  });
}

export function findPaidOrderDownload(id, userId) {
  return prisma.order.findFirst({
    where: { id, userId, isPaid: true },
    select: {
      id: true,
      orderItems: {
        select: { product: { select: { name: true, type: true, downloadUrl: true } } },
      },
    },
  });
}

export function findOrderForPayment(id, userId) {
  return prisma.order.findFirst({
    where: { id, userId },
    select: {
      id: true, total: true, isPaid: true, status: true, paymentMethod: true,
      paymentPhone: true, mpesaPhone: true,
      orderItems: { select: { product: { select: { category: true } } } },
    },
  });
}

export function findOrderForInvoice(id) {
  return prisma.order.findUnique({
    where: { id },
    include: {
      user: true,
      guestCheckout: { select: { name: true, email: true, phone: true } },
      store: true,
      orderItems: { include: { product: true } },
    },
  });
}

export function findReceiptByCode(invoiceCode) {
  return prisma.order.findUnique({ where: { invoiceCode }, select: { invoiceCode: true, invoiceNumber: true, isPaid: true, total: true, generatedAt: true, store: { select: { name: true } }, orderItems: { select: { product: { select: { name: true } }, quantity: true, price: true } } } });
}

export function findUserRole(id) {
  return prisma.user.findUnique({ where: { id }, select: { role: true } });
}

export function invoiceCodeExists(invoiceCode) {
  return prisma.order.findFirst({ where: { invoiceCode }, select: { id: true } });
}

export function issueOrderInvoice(id, invoiceCode) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${id} FOR UPDATE`;
    const existing = await tx.order.findUnique({
      where: { id },
      include: {
        user: true,
        guestCheckout: { select: { name: true, email: true, phone: true } },
        store: true,
        orderItems: { include: { product: true } },
      },
    });
    if (!existing) throw new Error("ORDER_NOT_FOUND");
    if (existing.invoiceCode) return existing;
    const next = await tx.$queryRaw`
      INSERT INTO invoice_counters ("id", "last_number", "updated_at")
      VALUES (1, 1, NOW())
      ON CONFLICT ("id") DO UPDATE SET "last_number" = invoice_counters."last_number" + 1, "updated_at" = NOW()
      RETURNING "last_number" AS "invoiceNumber"
    `;
    const row = Array.isArray(next) ? next[0] : next;
    const invoiceNumber = row?.invoiceNumber ?? row?.last_number ?? null;
    if (invoiceNumber == null) throw new Error("INVOICE_COUNTER_FAILED");
    return tx.order.update({
      where: { id },
      data: { invoiceCode, invoiceNumber, generatedAt: new Date() },
      include: {
        user: true,
        store: true,
        orderItems: { include: { product: true } },
      },
    });
  });
}

export function findStoreOrders(storeId, status, page, limit) {
  return prisma.order.findMany({
    where: { storeId, ...(status ? { status } : {}) },
    include: {
      user: { select: { id: true, name: true, email: true, phoneNumber: true } },
      guestCheckout: { select: { name: true, email: true, phone: true } },
      orderItems: { include: { product: { select: { id: true, name: true, images: true, category: true, type: true, downloadUrl: true } } } },
      bookingSlots: true,
      refunds: true,
    },
    skip: (page - 1) * limit,
    take: limit,
    orderBy: { createdAt: "desc" },
  });
}

export function transitionStoreOrder(storeId, orderId, status) {
  return prisma.$transaction(async (tx) => {
    const currentOrder = await tx.order.findFirst({
      where: { id: orderId, storeId },
      include: { orderItems: { include: { product: true } } },
    });
    if (!currentOrder) throw new Error("ORDER_NOT_FOUND");
    const priorStatus = currentOrder.status;
    const isApproval = status === "VIEWING_SCHEDULED" && priorStatus === "BOOKING_REQUESTED";
    const isRejection = status === "CANCELLED" && priorStatus === "BOOKING_REQUESTED";
    const isCancelling = status === "CANCELLED" && priorStatus !== "CANCELLED" && !isRejection;
    const isRestoring = priorStatus === "CANCELLED" && status !== "CANCELLED";
    if (isApproval && !currentOrder.mpesaPhone) throw new Error("MISSING_PHONE_FOR_STK");
    if (isCancelling || isRestoring) {
      for (const item of currentOrder.orderItems) {
        if (item.product?.type !== "IN_PERSON_SESSION") continue;
        if (isCancelling) {
          await tx.product.update({ where: { id: item.product.id }, data: { ticketsSold: { decrement: item.quantity } } });
        } else {
          const product = await tx.product.findUnique({ where: { id: item.product.id }, select: { ticketsSold: true, maxCapacity: true } });
          if ((product?.maxCapacity || 0) > 0 && (product?.ticketsSold || 0) + item.quantity > product.maxCapacity) throw new Error("CAPACITY_EXCEEDED");
          await tx.product.update({ where: { id: item.product.id }, data: { ticketsSold: { increment: item.quantity } } });
        }
      }
    }
    const paymentWindow = status === "VIEWING_COMPLETED" && priorStatus === "VIEWING_SCHEDULED" && !currentOrder.isPaid
      ? { paymentInitiatedAt: new Date(), paymentExpiresAt: new Date(Date.now() + 15 * 60 * 1000) } : {};
    const order = await tx.order.update({ where: { id: orderId }, data: { status, ...paymentWindow } });
    if (isApproval || isRejection) {
      await tx.bookingSlot.updateMany({ where: { orderId, status: "PENDING" }, data: { status: isApproval ? "CONFIRMED" : "CANCELLED" } });
    }
    return { order, priorStatus, buyerId: currentOrder.userId };
  });
}
