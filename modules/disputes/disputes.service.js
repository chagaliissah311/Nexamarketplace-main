// Dispute application service. Consumers import through modules/disputes/index.js.
import prisma from "@/lib/prisma";
import {
  findDisputeForModeration, findDisputeForUser, insertDisputeEvidence,
  listDisputesForAdmin, listDisputesForUser,
} from "./disputes.repository.js";

export function getDisputesForAdmin() { return listDisputesForAdmin(); }
export function getDisputeForAdmin(id) { return findDisputeForModeration(id); }
export async function moderateDispute(disputeId, status, resolution, actorId) {
  const dispute = await findDisputeForModeration(disputeId);
  if (!dispute) return null;
  return transitionDispute(disputeId, status, resolution, dispute, dispute.orderId, "admin", actorId);
}
export function getDisputesForUser(userId, status) { return listDisputesForUser(userId, status?.toUpperCase()); }
export function getDisputeForUser(id, userId, details = false) { return findDisputeForUser(id, userId, details); }
export function addDisputeEvidence(id, userId, data) { return insertDisputeEvidence(id, userId, data); }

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
  if (order.userId !== openedBy && order.store?.userId !== openedBy) throw new Error("You cannot dispute this order");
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
    await tx.disputeTimeline.create({
      data: { disputeId: dispute.id, actorId: openedBy, action: "DISPUTE_OPENED", toStatus: "OPEN", note: reason.trim() },
    });

    return dispute;
  });
}

export async function transitionDispute(disputeId, newStatus, resolution, dispute, orderId, actorRole = "admin", actorId = "system") {
  const normalized = String(newStatus).toUpperCase();
  const allowed = ["VENDOR_RESPONSE", "ARBITRATION", "RESOLVED_VENDOR", "RESOLVED_BUYER", "CANCELLED"];
  if (!allowed.includes(normalized)) throw new Error(`Invalid status: ${newStatus}`);

  const currentStatus = String(dispute?.status || "").toUpperCase();
  const role = String(actorRole).toLowerCase();

  if (role !== "admin") {
    if (normalized === "RESOLVED_BUYER" || normalized === "RESOLVED_VENDOR" || normalized === "CANCELLED") {
      throw new Error("Only an admin can resolve or cancel this dispute");
    }
    if (normalized === "VENDOR_RESPONSE" && role !== "vendor") {
      throw new Error("Only the vendor can respond to this dispute");
    }
    if (currentStatus === "OPEN" && normalized === "VENDOR_RESPONSE" && role !== "vendor") {
      throw new Error("Only the vendor can respond to this dispute");
    }
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.dispute.update({
      where: { id: disputeId },
      data: {
        status: normalized,
        resolution: resolution || null,
        resolvedAt: ["RESOLVED_BUYER", "RESOLVED_VENDOR", "CANCELLED"].includes(normalized) ? new Date() : null,
      },
      include: {
        order: { include: { user: { select: { name: true, email: true } }, store: { select: { name: true } } } },
      },
    });
    await tx.disputeTimeline.create({
      data: {
        disputeId, actorId, action: "STATUS_CHANGED", fromStatus: currentStatus,
        toStatus: normalized, note: resolution?.trim() || null,
      },
    });
    if (normalized === "RESOLVED_BUYER") {
      await tx.order.update({ where: { id: orderId }, data: { status: "REFUNDED" } });
    } else if (normalized === "RESOLVED_VENDOR") {
      await tx.order.update({ where: { id: orderId }, data: { status: "COMPLETED" } });
    }
    return updated;
  });
}
