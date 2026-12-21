import prisma from "@/lib/prisma";
import { adjustCommissionForRefund, lockTicketOrderEvents, toMinorUnits } from "@/modules/ambassadors";
import { compensateFailedRefund } from "@/modules/ambassadors/index.js";
import { recordRefundDebit } from "@/modules/earnings";
import { getOrderItemIssuedQuantity, GROUP_BUNDLE_ISSUED_PASSES } from "@/modules/orders/group-bundle.js";

function formatMinorUnits(value) {
  const major = value / 100n;
  const minor = String(value % 100n).padStart(2, "0");
  return `${major}.${minor}`;
}

function orderTicketRefundAmount(order, selectedIds) {
  const tickets = [...order.tickets].sort((left, right) =>
    left.createdAt.getTime() - right.createdAt.getTime() || left.id.localeCompare(right.id));
  const itemQuantity = order.orderItems.reduce((sum, item) => sum + getOrderItemIssuedQuantity(item), 0);
  if (!tickets.length || tickets.length !== itemQuantity) throw new Error("ORDER_TICKETS_NOT_READY");

  const totalMinor = toMinorUnits(order.total);
  const weights = tickets.map((ticket) => toMinorUnits(ticket.price));
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0n);
  if (totalWeight <= 0n) throw new Error("TICKET_PRICES_NOT_READY");

  const allocations = tickets.map((ticket, index) => {
    const weightedAmount = totalMinor * weights[index];
    return {
      ticket,
      amount: weightedAmount / totalWeight,
      remainder: weightedAmount % totalWeight,
    };
  });
  let remaining = totalMinor - allocations.reduce((sum, allocation) => sum + allocation.amount, 0n);
  const remainderOrder = [...allocations].sort((left, right) =>
    left.remainder === right.remainder ? left.ticket.id.localeCompare(right.ticket.id) :
      left.remainder > right.remainder ? -1 : 1);
  for (const allocation of remainderOrder) {
    if (remaining <= 0n) break;
    allocation.amount += 1n;
    remaining -= 1n;
  }

  return allocations.reduce((sum, allocation) => selectedIds.has(allocation.ticket.id)
    ? sum + allocation.amount
    : sum, 0n);
}

async function restoreTicketsAfterFailedRefund(tx, refund, order, now) {
  const selectedIds = new Set(refund.ticketIds || []);
  const tickets = refund.bundleGroupId
    ? order.tickets.filter((ticket) => ticket.bundleGroupId === refund.bundleGroupId)
    : order.tickets.filter((ticket) => selectedIds.has(ticket.id));
  if (!tickets.length ||
    (refund.bundleGroupId && tickets.length !== GROUP_BUNDLE_ISSUED_PASSES) ||
    (!refund.bundleGroupId && tickets.length !== selectedIds.size) ||
    tickets.some((ticket) => ticket.status !== "CANCELLED")) return 0;

  const events = new Map(order.orderItems
    .map((item) => item.product?.event)
    .filter(Boolean)
    .map((event) => [event.id, event]));
  if (tickets.some((ticket) => {
    const event = events.get(ticket.eventId);
    return !event || event.status !== "PUBLISHED" || !event.ticketingEnabled ||
      new Date(event.startsAt) <= now;
  })) return 0;

  const productByEvent = new Map();
  for (const item of order.orderItems) {
    const eventId = item.product?.event?.id;
    if (!eventId) continue;
    if (productByEvent.has(eventId) && productByEvent.get(eventId) !== item.productId) return 0;
    productByEvent.set(eventId, item.productId);
  }

  const productCounts = new Map();
  const tierCounts = new Map();
  for (const ticket of tickets) {
    const productId = productByEvent.get(ticket.eventId);
    if (!productId) return 0;
    productCounts.set(productId, (productCounts.get(productId) || 0) + 1);
    if (ticket.tierId) tierCounts.set(ticket.tierId, (tierCounts.get(ticket.tierId) || 0) + 1);
  }

  const products = new Map();
  for (const productId of [...productCounts.keys()].sort()) {
    const product = await tx.product.findUnique({
      where: { id: productId },
      select: { id: true, ticketsSold: true, maxCapacity: true },
    });
    if (!product || (product.maxCapacity > 0 &&
      product.ticketsSold + productCounts.get(productId) > product.maxCapacity)) return 0;
    products.set(productId, product);
  }

  const tiers = new Map();
  for (const tierId of [...tierCounts.keys()].sort()) {
    const tier = await tx.eventTicketTier.findUnique({
      where: { id: tierId },
      select: { id: true, soldCount: true, capacity: true },
    });
    if (!tier || (tier.capacity != null && tier.soldCount + tierCounts.get(tierId) > tier.capacity)) return 0;
    tiers.set(tierId, tier);
  }

  for (const [productId, product] of products) {
    const updated = await tx.product.updateMany({
      where: {
        id: productId,
        ticketsSold: product.ticketsSold,
        OR: [
          { maxCapacity: null },
          { maxCapacity: { lte: 0 } },
          { maxCapacity: { gte: product.ticketsSold + productCounts.get(productId) } },
        ],
      },
      data: { ticketsSold: { increment: productCounts.get(productId) } },
    });
    if (!updated.count) throw new Error("TICKET_RESTORATION_CAPACITY_CHANGED");
  }

  for (const [tierId, tier] of tiers) {
    const updated = await tx.eventTicketTier.updateMany({
      where: {
        id: tierId,
        soldCount: tier.soldCount,
        OR: [
          { capacity: null },
          { capacity: { gte: tier.soldCount + tierCounts.get(tierId) } },
        ],
      },
      data: { soldCount: { increment: tierCounts.get(tierId) } },
    });
    if (!updated.count) throw new Error("TICKET_RESTORATION_CAPACITY_CHANGED");
  }

  const updatedTickets = await tx.ticket.updateMany({
    where: { id: { in: tickets.map((ticket) => ticket.id) }, orderId: order.id, status: "CANCELLED" },
    data: { status: "ACTIVE" },
  });
  if (updatedTickets.count !== tickets.length) throw new Error("TICKET_RESTORATION_STATE_CHANGED");

  if (refund.bundleGroupId) {
    await tx.orderBundle.updateMany({ where: { bundleGroupId: refund.bundleGroupId, status: "REFUND_FAILED" }, data: { status: "ISSUED" } });
  }

  if (order.status === "CANCELLED") {
    await tx.order.update({ where: { id: order.id }, data: { status: "CONFIRMED" } });
  }
  return tickets.length;
}

function refundInclude() {
  return {
    order: {
      select: {
        id: true,
        status: true,
        isPaid: true,
        total: true,
        paymentPhone: true,
        mpesaPhone: true,
        user: { select: { email: true, phoneNumber: true } },
        guestCheckout: { select: { email: true, phone: true } },
        tickets: {
          select: {
            id: true,
            eventId: true,
            tierId: true,
            status: true,
            ticketCode: true,
            attendeeName: true,
            price: true,
            bundleGroupId: true,
            bundleIndex: true,
            isBundleFreePass: true,
            createdAt: true,
            tier: { select: { name: true } },
          },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        },
        orderItems: { select: { quantity: true, bundles: true } },
      },
    },
  };
}

function serializeBundleAmounts(order) {
  return {
    ...order,
    orderItems: (order.orderItems || []).map((item) => ({
      ...item,
      bundles: (item.bundles || []).map((bundle) => ({ ...bundle, paidAmountCents: Number(bundle.paidAmountCents) })),
    })),
  };
}

export async function listOrderRefunds({ status, page = 1, pageSize = 25 } = {}) {
  const where = status ? { status } : { status: { in: ["PENDING", "PROCESSING", "FAILED"] } };
  const [items, total] = await Promise.all([
    prisma.refund.findMany({
      where,
      include: refundInclude(),
      orderBy: { createdAt: "asc" },
      skip: (page - 1) * pageSize,
      take: pageSize + 1,
    }),
    prisma.refund.count({ where }),
  ]);
  return {
    items: items.slice(0, pageSize).map((refund) => ({ ...refund, order: serializeBundleAmounts(refund.order) })),
    page,
    pageSize,
    total,
    hasMore: items.length > pageSize,
  };
}

export async function listTicketRefundEligibleOrders({ page = 1, pageSize = 25 } = {}) {
  const orders = await prisma.order.findMany({
    where: {
      isPaid: true,
      status: { notIn: ["REFUNDED", "REQUIRES_REVIEW"] },
      OR: [
        { tickets: { some: { status: "ACTIVE" } } },
        { refunds: { some: { status: "FAILED" } } },
      ],
    },
    select: {
      id: true,
      status: true,
      total: true,
      paymentPhone: true,
      mpesaPhone: true,
      user: { select: { email: true, phoneNumber: true } },
      guestCheckout: { select: { email: true, phone: true } },
      orderItems: { select: { quantity: true, bundles: { select: { id: true, bundleGroupId: true, paidAmountCents: true, status: true } } } },
      tickets: {
        select: {
          id: true,
          status: true,
          ticketCode: true,
          attendeeName: true,
          bundleGroupId: true,
          bundleIndex: true,
          isBundleFreePass: true,
          tierId: true,
          eventId: true,
          createdAt: true,
          tier: { select: { name: true } },
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      },
      refunds: { where: { status: "FAILED" }, select: { id: true, ticketIds: true, bundleGroupId: true } },
    },
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * pageSize,
    take: pageSize + 1,
  });
  const hasMore = orders.length > pageSize;
  return {
    items: orders.slice(0, pageSize).map(serializeBundleAmounts),
    page,
    pageSize,
    hasMore,
  };
}

export async function createTicketRefund({ orderId, ticketIds = [], bundleGroupId = null, reason, actorId }) {
  return prisma.$transaction(async (tx) => {
    const initialOrder = await tx.order.findUnique({
      where: { id: orderId },
      include: { orderItems: { include: { bundles: true, product: { include: { event: true } } } } },
    });
    if (!initialOrder) throw new Error("ORDER_NOT_FOUND");

    await lockTicketOrderEvents(tx, [initialOrder]);
    await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: {
        orderItems: { include: { bundles: true, product: { include: { event: true } } } },
        tickets: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
        refunds: true,
        store: { select: { userId: true } },
      },
    });
    if (!order.isPaid || ["REFUNDED", "REQUIRES_REVIEW"].includes(order.status)) {
      throw new Error("ORDER_NOT_REFUNDABLE");
    }
    if (bundleGroupId && ticketIds.length) throw new Error("GROUP_BUNDLE_REFUND_REQUIRES_BUNDLE_ID");
    if (new Set(ticketIds).size !== ticketIds.length) throw new Error("DUPLICATE_TICKETS");
    const bundle = bundleGroupId
      ? order.orderItems.flatMap((item) => item.bundles || []).find((item) => item.bundleGroupId === bundleGroupId)
      : null;
    if (bundleGroupId && !bundle) throw new Error("BUNDLE_NOT_IN_ORDER");
    const selectedTickets = bundleGroupId
      ? order.tickets.filter((ticket) => ticket.bundleGroupId === bundleGroupId)
      : order.tickets.filter((ticket) => ticketIds.includes(ticket.id));
    if (bundleGroupId && selectedTickets.length !== GROUP_BUNDLE_ISSUED_PASSES) throw new Error("ORDER_TICKETS_NOT_READY");
    if (!bundleGroupId && selectedTickets.length !== ticketIds.length) throw new Error("TICKET_NOT_IN_ORDER");
    if (!bundleGroupId && selectedTickets.some((ticket) => ticket.bundleGroupId)) throw new Error("GROUP_BUNDLE_REFUND_REQUIRES_BUNDLE_ID");
    const selectedIds = new Set(selectedTickets.map((ticket) => ticket.id));

    const unresolvedRefunds = order.refunds.filter((refund) => ["PENDING", "PROCESSING"].includes(refund.status));
    if (unresolvedRefunds.some((refund) => refund.ticketIds.some((ticketId) => selectedIds.has(ticketId)))) {
      throw new Error("TICKET_REFUND_ALREADY_PENDING");
    }
    if (unresolvedRefunds.some((refund) => refund.bundleGroupId === bundleGroupId && bundleGroupId)) {
      throw new Error("BUNDLE_REFUND_ALREADY_PENDING");
    }
    if (unresolvedRefunds.some((refund) => refund.ticketIds.length === 0 && !refund.bundleGroupId)) {
      throw new Error("ORDER_REFUND_ALREADY_PENDING");
    }

    const previouslyFailedTicketIds = new Set(order.refunds
      .filter((refund) => refund.status === "FAILED")
      .flatMap((refund) => refund.ticketIds));
    const previouslyFailedBundleIds = new Set(order.refunds
      .filter((refund) => refund.status === "FAILED")
      .map((refund) => refund.bundleGroupId).filter(Boolean));
    if (selectedTickets.some((ticket) =>
      ticket.status !== "ACTIVE" && !(ticket.status === "CANCELLED" && (
        previouslyFailedTicketIds.has(ticket.id) || (bundleGroupId && previouslyFailedBundleIds.has(bundleGroupId))
      )))) {
      throw new Error("TICKET_NOT_REFUNDABLE");
    }

    if (bundleGroupId && bundle.status !== "ISSUED" && !previouslyFailedBundleIds.has(bundleGroupId)) throw new Error("TICKET_NOT_REFUNDABLE");
    const amountMinor = bundleGroupId ? BigInt(bundle.paidAmountCents) : orderTicketRefundAmount(order, selectedIds);
    if (amountMinor <= 0n) throw new Error("REFUND_AMOUNT_INVALID");
    const outstandingMinor = toMinorUnits(order.total) - order.refunds
      .filter((refund) => ["PENDING", "PROCESSING", "PROCESSED"].includes(refund.status))
      .reduce((sum, refund) => sum + toMinorUnits(refund.amount), 0n);
    if (amountMinor > outstandingMinor) throw new Error("REFUND_EXCEEDS_REMAINING_BALANCE");

    const refund = await tx.refund.create({
      data: {
        orderId,
        userId: order.userId,
        amount: formatMinorUnits(amountMinor),
        reason,
        ticketIds: bundleGroupId ? [] : ticketIds,
        ...(bundleGroupId ? { bundleGroupId } : {}),
        status: "PENDING",
      },
    });
    const newlyCancelled = selectedTickets.filter((ticket) => ticket.status === "ACTIVE");
    if (newlyCancelled.length) {
      const updateTickets = await tx.ticket.updateMany({
        where: { id: { in: newlyCancelled.map((ticket) => ticket.id) }, status: "ACTIVE" },
        data: { status: "CANCELLED" },
      });
      if (updateTickets.count !== newlyCancelled.length) throw new Error("TICKET_STATE_CHANGED");

      const countsByTier = new Map();
      for (const ticket of newlyCancelled) {
        if (ticket.tierId) countsByTier.set(ticket.tierId, (countsByTier.get(ticket.tierId) || 0) + 1);
      }
      for (const [tierId, count] of countsByTier) {
        const updated = await tx.eventTicketTier.updateMany({
          where: { id: tierId, soldCount: { gte: count } },
          data: { soldCount: { decrement: count } },
        });
        if (!updated.count) throw new Error("TICKET_INVENTORY_STATE_INVALID");
      }
      for (const item of order.orderItems) {
        const count = newlyCancelled.filter((ticket) => ticket.eventId === item.product?.event?.id).length;
        if (!count) continue;
        const updatedProduct = await tx.product.updateMany({
          where: { id: item.productId, ticketsSold: { gte: count } },
          data: { ticketsSold: { decrement: count } },
        });
        if (!updatedProduct.count) throw new Error("TICKET_PRODUCT_INVENTORY_INVALID");
      }
    }

    if (bundleGroupId) {
      await tx.orderBundle.update({ where: { id: bundle.id }, data: { status: "REFUND_PENDING" } });
    }

    const allTicketsCancelled = order.tickets.every((ticket) =>
      selectedIds.has(ticket.id) || ticket.status === "CANCELLED");
    if (allTicketsCancelled) {
      await tx.order.update({ where: { id: orderId }, data: { status: "CANCELLED" } });
    }
    await recordRefundDebit(tx, refund, { requireEarning: true });
    await adjustCommissionForRefund(tx, { order, refund, actorId, reason });
    await tx.auditLog.create({
      data: {
        userId: actorId,
        entityType: "REFUND",
        entityId: refund.id,
        action: "TICKET_REFUND_REQUESTED",
        details: { orderId, ...(bundleGroupId ? { bundleGroupId } : { ticketIds }), amount: refund.amount, reason },
      },
    });
    return refund;
  });
}

export async function retryFailedOrderRefund({ refundId, actorId }) {
  const initial = await prisma.refund.findUnique({
    where: { id: refundId },
    select: { orderId: true },
  });
  if (!initial) throw new Error("REFUND_NOT_FOUND");

  return prisma.$transaction(async (tx) => {
    const initialOrder = await tx.order.findUnique({
      where: { id: initial.orderId },
      include: { orderItems: { include: { product: { include: { event: true } } } } },
    });
    if (!initialOrder) throw new Error("ORDER_NOT_FOUND");
    await lockTicketOrderEvents(tx, [initialOrder]);
    await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${initial.orderId} FOR UPDATE`;
    await tx.$queryRaw`SELECT "id" FROM "Refund" WHERE "id" = ${refundId} FOR UPDATE`;
    const failedRefund = await tx.refund.findUnique({ where: { id: refundId } });
    if (failedRefund.status !== "FAILED" || failedRefund.ticketIds.length || failedRefund.bundleGroupId) {
      throw new Error("FULL_REFUND_RETRY_NOT_AVAILABLE");
    }
    const order = await tx.order.findUnique({
      where: { id: initial.orderId },
      include: { refunds: true, orderItems: { include: { product: { include: { event: true } } } } },
    });
    const outstanding = toMinorUnits(order.total) - order.refunds
      .filter((refund) => ["PENDING", "PROCESSING", "PROCESSED"].includes(refund.status))
      .reduce((sum, refund) => sum + toMinorUnits(refund.amount), 0n);
    const amount = toMinorUnits(failedRefund.amount);
    if (amount <= 0n || amount > outstanding) throw new Error("REFUND_EXCEEDS_REMAINING_BALANCE");

    const retry = await tx.refund.create({
      data: {
        orderId: order.id,
        userId: order.userId,
        amount: failedRefund.amount,
        reason: failedRefund.reason || "Retry of previously failed full-order refund",
        status: "PENDING",
      },
    });
    await recordRefundDebit(tx, retry, { requireEarning: true });
    await adjustCommissionForRefund(tx, {
      order,
      refund: retry,
      actorId,
      reason: `Retry of failed refund ${failedRefund.id}`,
    });
    await tx.auditLog.create({
      data: {
        userId: actorId,
        entityType: "REFUND",
        entityId: retry.id,
        action: "FULL_REFUND_RETRIED",
        details: { orderId: order.id, previousRefundId: failedRefund.id, amount: retry.amount },
      },
    });
    return retry;
  });
}

export async function transitionOrderRefund({ refundId, action, providerReference, reason, actorId, now = new Date() }) {
  const initial = await prisma.refund.findUnique({
    where: { id: refundId },
    select: { orderId: true },
  });
  if (!initial) throw new Error("REFUND_NOT_FOUND");

  return prisma.$transaction(async (tx) => {
    const initialOrder = await tx.order.findUnique({
      where: { id: initial.orderId },
      include: { orderItems: { include: { product: { include: { event: true } } } } },
    });
    if (!initialOrder) throw new Error("ORDER_NOT_FOUND");
    await lockTicketOrderEvents(tx, [initialOrder]);
    await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${initial.orderId} FOR UPDATE`;
    await tx.$queryRaw`SELECT "id" FROM "Refund" WHERE "id" = ${refundId} FOR UPDATE`;
    const refund = await tx.refund.findUnique({ where: { id: refundId } });
    const order = await tx.order.findUnique({
      where: { id: initial.orderId },
      include: {
        orderItems: { include: { product: { include: { event: true } } } },
        refunds: true,
        tickets: { select: { id: true, eventId: true, tierId: true, status: true, bundleGroupId: true } },
      },
    });
    if (action === "processing") {
      if (refund.status !== "PENDING") throw new Error("REFUND_NOT_PENDING");
      const updated = await tx.refund.update({
        where: { id: refundId },
        data: { status: "PROCESSING", processedBy: actorId },
      });
      await tx.auditLog.create({
        data: { userId: actorId, entityType: "REFUND", entityId: refundId, action: "REFUND_PROCESSING", details: { orderId: order.id } },
      });
      return updated;
    }
    if (action === "processed") {
      if (refund.status !== "PROCESSING") throw new Error("REFUND_NOT_PROCESSING");
      const updated = await tx.refund.update({
        where: { id: refundId },
        data: { status: "PROCESSED", providerReference, processedBy: actorId, processedAt: now, failureReason: null },
      });
      if (refund.bundleGroupId) {
        await tx.orderBundle.updateMany({ where: { bundleGroupId: refund.bundleGroupId, status: "REFUND_PENDING" }, data: { status: "REFUNDED" } });
      }
      const processedTotal = order.refunds
        .filter((item) => item.id !== refundId && item.status === "PROCESSED")
        .reduce((sum, item) => sum + toMinorUnits(item.amount), toMinorUnits(refund.amount));
      if (processedTotal >= toMinorUnits(order.total)) {
        await tx.order.update({ where: { id: order.id }, data: { status: "REFUNDED" } });
      }
      await tx.auditLog.create({
        data: {
          userId: actorId,
          entityType: "REFUND",
          entityId: refundId,
          action: "REFUND_PROCESSED",
          details: { orderId: order.id, providerReference, amount: refund.amount },
        },
      });
      return updated;
    }
    if (action === "failed") {
      if (!["PENDING", "PROCESSING"].includes(refund.status)) throw new Error("REFUND_NOT_IN_PROGRESS");
      const failureReason = reason.trim();
      const updated = await tx.refund.update({
        where: { id: refundId },
        data: { status: "FAILED", failureReason, processedBy: actorId },
      });
      if (refund.bundleGroupId) {
        await tx.orderBundle.updateMany({ where: { bundleGroupId: refund.bundleGroupId, status: "REFUND_PENDING" }, data: { status: "REFUND_FAILED" } });
      }
      await compensateFailedRefund(tx, { refund, order, actorId, reason: failureReason });
      const ticketsReactivated = refund.ticketIds.length || refund.bundleGroupId
        ? await restoreTicketsAfterFailedRefund(tx, refund, order, now)
        : null;
      await tx.auditLog.create({
        data: {
          userId: actorId,
          entityType: "REFUND",
          entityId: refundId,
          action: "REFUND_FAILED",
          details: { orderId: order.id, amount: refund.amount, reason: failureReason, ticketsReactivated },
        },
      });
      return { ...updated, ticketsReactivated };
    }
    throw new Error("INVALID_REFUND_ACTION");
  });
}
