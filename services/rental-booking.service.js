import prisma from "@/lib/prisma";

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

export async function createViewingBooking(userId, rentalId, phone) {
  const rental = await findRental(rentalId);
  if (!rental || rental.category !== "KENYAN_RENTAL_HOUSES") throw new Error("Rental not found");
  if (!rental.isAvailable) throw new Error("This rental is not available for viewing");

  const store = await findStore(rental.storeId);
  if (!store || store.userId === userId) throw new Error("You cannot book your own property");

  const viewingFee = Number(rental.viewingFee || 200);

  // ⏱️ PAYMENT TTL: 15 minutes for MPESA payments
  const now = new Date();
  const paymentExpiresAt = new Date(now.getTime() + 15 * 60 * 1000);

  const order = await prisma.order.create({
    data: {
      userId,
      storeId: rental.storeId,
      total: viewingFee,
      status: "VIEWING_SCHEDULED",
      paymentMethod: "MPESA",
      paymentInitiatedAt: now,
      paymentExpiresAt,
      orderItems: { create: { productId: rental.id, quantity: 1, price: viewingFee } },
    },
    include: { orderItems: true },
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
