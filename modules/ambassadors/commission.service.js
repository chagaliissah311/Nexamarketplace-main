import prisma from "@/lib/prisma";
import { getOrderItemPaidQuantity } from "@/modules/orders/group-bundle.js";

function toScaledInteger(value, scale) {
  const stringValue = String(value ?? "").trim();
  const match = stringValue.match(/^(\d+)(?:\.(\d+))?$/);
  if (!match) throw new Error("INVALID_COMMISSION_AMOUNT");

  const fraction = match[2] || "";
  if (fraction.slice(scale).replace(/0/g, "")) throw new Error("INVALID_COMMISSION_PRECISION");
  return BigInt(match[1]) * (10n ** BigInt(scale)) +
    BigInt(fraction.slice(0, scale).padEnd(scale, "0") || "0");
}

export function toMinorUnits(amount) {
  return toScaledInteger(amount, 2);
}

function roundHalfUpRatio(numerator, denominator) {
  if (numerator < 0n || denominator <= 0n) throw new Error("INVALID_COMMISSION_RATIO");
  return (2n * numerator + denominator) / (2n * denominator);
}

export function calculateCommissionAmount(grossAmountMinor, commissionRatePercent) {
  const gross = BigInt(grossAmountMinor);
  const rateHundredths = toScaledInteger(commissionRatePercent, 2);
  if (rateHundredths > 10_000n) throw new Error("INVALID_COMMISSION_RATE");
  return roundHalfUpRatio(gross * rateHundredths, 10_000n);
}

export async function lockTicketOrderEvents(tx, orders) {
  const eventIds = [...new Set((orders || [])
    .flatMap((order) => (order.orderItems || []).map((item) => item.product?.event?.id).filter(Boolean)))]
    .sort();
  for (const eventId of eventIds) {
    await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "id" = ${eventId} FOR UPDATE`;
  }
  const events = eventIds.length
    ? await tx.event.findMany({ where: { id: { in: eventIds } }, select: { id: true, status: true, startsAt: true, endsAt: true } })
    : [];
  return new Map(events.map((event) => [event.id, event]));
}

export function isCancelledTicketOrder(order, events = new Map()) {
  return ["CANCELLED", "REFUNDED"].includes(order?.status) ||
    (order?.orderItems || []).some((item) => {
      const eventId = item.product?.event?.id;
      const status = events.get(eventId)?.status || item.product?.event?.status;
      return String(status).toUpperCase() === "CANCELLED";
    });
}

export async function createLatePaymentRefundRequest(tx, order) {
  const existing = (order.refunds || []).find((refund) =>
    ["PENDING", "PROCESSING", "PROCESSED"].includes(refund.status)
  );
  if (existing) return existing;
  return tx.refund.create({
    data: {
      orderId: order.id,
      userId: order.userId,
      amount: order.total,
      reason: "Payment completed after ticket order or event cancellation; manual review required",
      status: "PENDING",
    },
  });
}

function sumAdjustment(adjustments, field) {
  return adjustments.reduce((sum, adjustment) => sum + BigInt(adjustment[field]), 0n);
}

function auditDetails({ refundId, reason, ticketCountDelta, grossAmountDelta, commissionAmountDelta }) {
  return {
    ...(refundId ? { refundId } : {}),
    reason,
    ticketCountDelta,
    grossAmountDelta: grossAmountDelta.toString(),
    commissionAmountDelta: commissionAmountDelta.toString(),
  };
}

async function lockCommission(tx, commissionId) {
  await tx.$queryRaw`SELECT "id" FROM "Commission" WHERE "id" = ${commissionId} FOR UPDATE`;
}

async function writeAdjustment(tx, commission, {
  refundId = null,
  type,
  ticketCountDelta,
  grossAmountDelta,
  commissionAmountDelta,
  reason,
  actorId = null,
}) {
  const adjustment = await tx.commissionAdjustment.create({
    data: {
      commissionId: commission.id,
      refundId,
      type,
      ticketCountDelta,
      grossAmountDelta,
      commissionAmountDelta,
      reason,
      actorId,
    },
  });
  await tx.ambassadorAuditLog.create({
    data: {
      ambassadorId: commission.ambassadorId,
      eventId: commission.eventId,
      commissionId: commission.id,
      actorId,
      action: {
        CLAWBACK: "COMMISSION_CLAWBACK",
        REDUCTION: "COMMISSION_REDUCED",
        REVERSAL: "COMMISSION_REVERSED",
      }[type],
      details: auditDetails({ refundId, reason, ticketCountDelta, grossAmountDelta, commissionAmountDelta }),
    },
  });
  return adjustment;
}

export async function createTicketCommissionsForPaidOrders(tx, orderIds, now = new Date()) {
  const uniqueIds = [...new Set((Array.isArray(orderIds) ? orderIds : [orderIds]).filter(Boolean))];
  if (!uniqueIds.length) return 0;

  const orders = await tx.order.findMany({
    where: {
      id: { in: uniqueIds },
      isPaid: true,
      ambassadorId: { not: null },
      status: { notIn: ["CANCELLED", "REFUNDED", "REQUIRES_REVIEW", "EXPIRED"] },
    },
    include: {
      orderItems: {
        include: {
          bundles: true,
          product: {
            select: {
              event: { select: { id: true, status: true, startsAt: true, endsAt: true } },
            },
          },
        },
      },
    },
  });
  const events = await lockTicketOrderEvents(tx, orders);
  const assignments = orders.flatMap((order) =>
    (order.orderItems || [])
      .map((item) => item.product?.event?.id)
      .filter(Boolean)
      .map((eventId) => ({ ambassadorId: order.ambassadorId, eventId })),
  );
  const ambassadorIds = [...new Set(assignments.map(({ ambassadorId }) => ambassadorId))].sort();
  const assignmentByKey = new Map(assignments.map((assignment) => [JSON.stringify([assignment.ambassadorId, assignment.eventId]), assignment]));
  const assignmentKeys = [...assignmentByKey.keys()].sort();
  for (const ambassadorId of ambassadorIds) {
    await tx.$queryRaw`SELECT "id" FROM "Ambassador" WHERE "id" = ${ambassadorId} FOR UPDATE`;
  }
  for (const key of assignmentKeys) {
    const { ambassadorId, eventId } = assignmentByKey.get(key);
    await tx.$queryRaw`SELECT "id" FROM "EventAmbassador" WHERE "ambassadorId" = ${ambassadorId} AND "eventId" = ${eventId} FOR UPDATE`;
  }
  const [ambassadors, activeAssignments] = await Promise.all([
    ambassadorIds.length
      ? tx.ambassador.findMany({ where: { id: { in: ambassadorIds } }, select: { id: true, status: true } })
      : [],
    assignments.length
      ? tx.eventAmbassador.findMany({
        where: {
          ambassadorId: { in: ambassadorIds },
          eventId: { in: [...new Set(assignments.map(({ eventId }) => eventId))] },
          status: "ACTIVE",
        },
        select: { ambassadorId: true, eventId: true },
      })
      : [],
  ]);
  const activeAmbassadorIds = new Set(ambassadors.filter((ambassador) => ambassador.status === "ACTIVE").map((ambassador) => ambassador.id));
  const activeAssignmentKeys = new Set(activeAssignments.map(({ ambassadorId, eventId }) => JSON.stringify([ambassadorId, eventId])));
  const commissions = [];
  for (const order of orders) {
    const items = order.orderItems || [];
    const eventIds = [...new Set(items.map((item) => item.product?.event?.id).filter(Boolean))];
    if (eventIds.length !== 1 || items.some((item) => !item.product?.event)) {
      throw new Error("ATTRIBUTED_ORDER_MUST_CONTAIN_ONE_EVENT");
    }
    const event = events.get(eventIds[0]) || items[0].product.event;
    if (String(event.status).toUpperCase() === "CANCELLED") continue;
    if (!activeAmbassadorIds.has(order.ambassadorId) || !activeAssignmentKeys.has(JSON.stringify([order.ambassadorId, event.id]))) continue;
    if (order.commissionRateSnapshot == null) throw new Error("ATTRIBUTED_ORDER_RATE_SNAPSHOT_REQUIRED");

    const ticketCount = items.reduce((sum, item) => sum + getOrderItemPaidQuantity(item), 0);
    const totalMinor = toMinorUnits(order.total);
    const platformFeeMinor = toMinorUnits(order.platformFee || 0);
    const grossAmount = totalMinor > platformFeeMinor ? totalMinor - platformFeeMinor : 0n;
    if (ticketCount <= 0 || grossAmount <= 0n) continue;

    const commissionAmount = calculateCommissionAmount(grossAmount, order.commissionRateSnapshot);
    if (commissionAmount <= 0n) continue;
    const holdUntil = event.endsAt || event.startsAt;
    commissions.push({
      ambassadorId: order.ambassadorId,
      orderId: order.id,
      eventId: event.id,
      ticketCount,
      grossAmount,
      commissionAmount,
      status: holdUntil && new Date(holdUntil) <= now ? "APPROVED" : "PENDING",
    });
  }
  if (!commissions.length) return 0;

  const result = await tx.commission.createMany({ data: commissions, skipDuplicates: true });
  return result.count;
}

export async function releaseDueCommissions(now = new Date()) {
  return prisma.commission.updateMany({
    where: {
      status: "PENDING",
      event: {
        is: {
          OR: [
            { endsAt: { lte: now } },
            { endsAt: null, startsAt: { lte: now } },
          ],
        },
      },
    },
    data: { status: "APPROVED" },
  });
}

export async function adjustCommissionForRefund(tx, { order, refund, actorId = null, reason }) {
  const commission = await tx.commission.findUnique({
    where: { orderId: order.id },
    include: { adjustments: true },
  });
  if (!commission || commission.adjustments.some((adjustment) => adjustment.refundId === refund.id)) return null;
  await lockCommission(tx, commission.id);

  const lockedCommission = await tx.commission.findUnique({
    where: { id: commission.id },
    include: { adjustments: true },
  });
  if (!lockedCommission || lockedCommission.adjustments.some((adjustment) => adjustment.refundId === refund.id)) return null;

  const originalGross = BigInt(lockedCommission.grossAmount);
  const originalCommission = BigInt(lockedCommission.commissionAmount);
  const previousGrossDelta = sumAdjustment(lockedCommission.adjustments, "grossAmountDelta");
  const previousCommissionDelta = sumAdjustment(lockedCommission.adjustments, "commissionAmountDelta");
  const previousTicketDelta = lockedCommission.adjustments.reduce((sum, adjustment) => sum + adjustment.ticketCountDelta, 0);
  const grossRemaining = originalGross + previousGrossDelta;
  const commissionRemaining = originalCommission + previousCommissionDelta;
  const ticketCountRemaining = lockedCommission.ticketCount + previousTicketDelta;
  if (grossRemaining <= 0n || commissionRemaining <= 0n || ticketCountRemaining <= 0) return null;

  const orderTotal = toMinorUnits(order.total);
  const refundAmount = toMinorUnits(refund.amount);
  if (orderTotal <= 0n || refundAmount <= 0n) return null;
  const grossReduction = refundAmount >= orderTotal
    ? grossRemaining
    : (() => {
      const proportional = roundHalfUpRatio(originalGross * refundAmount, orderTotal);
      return proportional > grossRemaining ? grossRemaining : proportional;
    })();
  if (grossReduction <= 0n) return null;

  const previouslyReducedGross = originalGross - grossRemaining;
  const previouslyReducedCommission = originalCommission - commissionRemaining;
  const targetReducedGross = previouslyReducedGross + grossReduction;
  const targetReducedCommission = roundHalfUpRatio(originalCommission * targetReducedGross, originalGross);
  const commissionReduction = targetReducedCommission - previouslyReducedCommission > commissionRemaining
    ? commissionRemaining
    : targetReducedCommission - previouslyReducedCommission;
  const targetReducedTickets = Number(roundHalfUpRatio(
    BigInt(lockedCommission.ticketCount) * targetReducedGross,
    originalGross,
  ));
  const previouslyReducedTickets = lockedCommission.ticketCount - ticketCountRemaining;
  const ticketReduction = Math.min(ticketCountRemaining, Math.max(0, targetReducedTickets - previouslyReducedTickets));
  const fullReversal = grossReduction >= grossRemaining;
  const paid = lockedCommission.status === "PAID";
  const adjustmentType = paid ? "CLAWBACK" : fullReversal ? "REVERSAL" : "REDUCTION";

  const adjustment = await writeAdjustment(tx, lockedCommission, {
    refundId: refund.id,
    type: adjustmentType,
    ticketCountDelta: -ticketReduction,
    grossAmountDelta: -grossReduction,
    commissionAmountDelta: -commissionReduction,
    reason,
    actorId,
  });
  if (fullReversal && !paid) {
    await tx.commission.update({ where: { id: lockedCommission.id }, data: { status: "REVERSED" } });
  }
  return adjustment;
}

export async function reverseEventCommissions(tx, { eventId, actorId = null, reason }) {
  const initial = await tx.commission.findMany({
    where: { eventId },
    select: { id: true },
    orderBy: { id: "asc" },
  });
  for (const { id } of initial) await lockCommission(tx, id);

  const commissions = await tx.commission.findMany({
    where: { eventId },
    include: { adjustments: true },
    orderBy: { id: "asc" },
  });
  let reversed = 0;
  for (const commission of commissions) {
    const grossRemaining = BigInt(commission.grossAmount) + sumAdjustment(commission.adjustments, "grossAmountDelta");
    const commissionRemaining = BigInt(commission.commissionAmount) + sumAdjustment(commission.adjustments, "commissionAmountDelta");
    const ticketCountRemaining = commission.ticketCount + commission.adjustments.reduce((sum, adjustment) => sum + adjustment.ticketCountDelta, 0);
    if (grossRemaining <= 0n && commissionRemaining <= 0n && ticketCountRemaining <= 0) continue;

    const paid = commission.status === "PAID";
    await writeAdjustment(tx, commission, {
      type: paid ? "CLAWBACK" : "REVERSAL",
      ticketCountDelta: -Math.max(0, ticketCountRemaining),
      grossAmountDelta: grossRemaining > 0n ? -grossRemaining : 0n,
      commissionAmountDelta: commissionRemaining > 0n ? -commissionRemaining : 0n,
      reason,
      actorId,
    });
    if (!paid) await tx.commission.update({ where: { id: commission.id }, data: { status: "REVERSED" } });
    reversed += 1;
  }
  return reversed;
}
