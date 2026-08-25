import prisma from "@/lib/prisma";

export async function findDisputes(openedBy, orderUserId, storeUserId) {
  const disputes = await prisma.dispute.findMany({
    where: {
      OR: [
        { openedBy },
        { order: { userId: orderUserId } },
        { order: { store: { userId: storeUserId } } },
      ],
    },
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

  return disputes;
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

export async function transitionDispute(disputeId, newStatus, resolution, dispute, orderId, actorRole = "admin") {
  const normalized = String(newStatus).toUpperCase();
  const allowed = ["VENDOR_RESPONSE", "ARBITRATION", "RESOLVED_VENDOR", "RESOLVED_BUYER", "CANCELLED"];
  if (!allowed.includes(normalized)) throw new Error(`Invalid status: ${newStatus}`);

  const currentStatus = String(dispute?.status || "").toUpperCase();
  const role = String(actorRole).toLowerCase();

  if (role !== "admin") {
    if (normalized === "RESOLVED_BUYER" || normalized === "RESOLVED_VENDOR" || normalized === "CANCELLED") {
      throw new Error("Only an admin can resolve or cancel this dispute");
    }
    if (normalized === "ARBITRATION" && role !== "admin") {
      throw new Error("Only an admin can escalate this dispute to arbitration");
    }
    if (normalized === "VENDOR_RESPONSE" && role !== "vendor") {
      throw new Error("Only the vendor can respond to this dispute");
    }
    if (currentStatus === "OPEN" && normalized === "VENDOR_RESPONSE" && role !== "vendor") {
      throw new Error("Only the vendor can respond to this dispute");
    }
  }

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
