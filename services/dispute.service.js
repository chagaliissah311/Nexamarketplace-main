import prisma from "@/lib/prisma";

export async function findDisputes(openedBy, orderUserId, storeUserId) {
  const disputes = await prisma.dispute.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      order: {
        include: {
          user: { select: { id: true, name: true, email: true } },
          store: { select: { id: true, name: true } },
          orderItems: { include: { product: { select: { name: true, images: true } } } },
        },
      },
    },
  });

  return disputes.filter(
    (d) => d.openedBy === openedBy || d.order.userId === orderUserId || d.order.store.userId === storeUserId
  );
}

export async function createDispute(orderId, openedBy, reason) {
  if (!orderId || !reason?.trim()) throw new Error("orderId and reason are required");

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { dispute: true, store: { select: { userId: true } } },
  });

  if (!order) throw new Error("Order not found");
  if (order.status === "REFUNDED" || order.status === "CANCELLED") throw new Error("Cannot dispute a closed order");
  if (order.dispute) throw new Error("A dispute already exists for this order");

  return prisma.$transaction(async (tx) => {
    const dispute = await tx.dispute.create({
      data: { orderId, openedBy, reason: reason.trim(), status: "OPEN" },
      include: {
        order: {
          include: {
            user: { select: { name: true, email: true } },
            store: { select: { name: true } },
          },
        },
      },
    });

    await tx.order.update({ where: { id: orderId }, data: { status: "DISPUTED" } });

    return dispute;
  });
}

export async function transitionDispute(disputeId, newStatus, resolution, dispute, orderId) {
  const normalized = String(newStatus).toUpperCase();
  const allowed = ["VENDOR_RESPONSE", "ARBITRATION", "RESOLVED_VENDOR", "RESOLVED_BUYER", "CANCELLED"];
  if (!allowed.includes(normalized)) throw new Error(`Invalid status: ${newStatus}`);

  const updated = await prisma.dispute.update({
    where: { id: disputeId },
    data: {
      status: normalized,
      resolution: resolution || null,
      resolvedAt: ["RESOLVED_BUYER", "RESOLVED_VENDOR", "CANCELLED"].includes(normalized) ? new Date() : null,
    },
    include: {
      order: {
        include: {
          user: { select: { name: true, email: true } },
          store: { select: { name: true } },
        },
      },
    },
  });

  if (normalized === "RESOLVED_BUYER") {
    await prisma.order.update({ where: { id: orderId }, data: { status: "REFUNDED" } });
  } else if (normalized === "RESOLVED_VENDOR") {
    await prisma.order.update({ where: { id: orderId }, data: { status: "COMPLETED" } });
  }

  return updated;
}
