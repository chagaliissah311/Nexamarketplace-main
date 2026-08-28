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
    include: { store: { select: { userId: true, name: true } } },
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
      store: true,
      orderItems: { include: { product: true } },
    },
  });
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
