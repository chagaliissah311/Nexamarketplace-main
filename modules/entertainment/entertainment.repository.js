import prisma from "@/lib/prisma";
import { recordRefundDebit } from "@/modules/earnings";
import { adjustCommissionForRefund, reverseEventCommissions, toMinorUnits } from "@/modules/ambassadors/index.js";

function formatMinorUnits(amount) {
  const major = amount / 100n;
  const minor = String(amount % 100n).padStart(2, "0");
  return `${major}.${minor}`;
}

export function findPublishedEvents(status, limit) {
  return prisma.event.findMany({
    // Store and admin product publishing can create Event records to support
    // ticket entitlements. Only organizer-created records have an organizer
    // identity, so keep product-backed entitlement records out of discovery.
    where: { status, archivedAt: null, ticketingEnabled: true, storeId: { not: null }, organizerName: { not: null } }, orderBy: { startsAt: "asc" }, take: limit,
    select: {
      id: true, title: true, slug: true, description: true, venue: true, category: true,
      heroImage: true, promoVideoUrl: true, organizerName: true, startsAt: true,
      latitude: true, longitude: true,
      product: { select: { images: true, category: true } },
      ticketTiers: { select: { id: true, name: true, description: true, benefits: true, price: true, capacity: true, soldCount: true, isActive: true, isGroupBundle: true, saleStartsAt: true, saleEndsAt: true }, where: { isActive: true } },
    },
  });
}

export function findPublishedEventBySlug(slug) {
  return prisma.event.findFirst({
    where: { slug, status: "PUBLISHED", archivedAt: null, ticketingEnabled: true, storeId: { not: null }, organizerName: { not: null } },
    include: {
      sessions: { orderBy: { startsAt: "asc" } },
      ticketTiers: { where: { isActive: true }, orderBy: { price: "asc" } },
      audition: { include: { slots: { where: { status: "OPEN" }, orderBy: { startsAt: "asc" } } } },
      product: { select: { id: true, images: true, category: true } },
      store: { select: { id: true, name: true, logo: true, status: true, createdAt: true, _count: { select: { events: true } } } },
      _count: { select: { tickets: true, checkIns: true } },
    },
  });
}

export function recordEventView(id) { return prisma.event.update({ where: { id }, data: { viewCount: { increment: 1 } }, select: { id: true } }); }
export function recordCampaignClick(eventId, campaign) { return prisma.eventCampaign.updateMany({ where: { eventId, campaign, status: "ACTIVE" }, data: { clicks: { increment: 1 } } }); }

export async function findOrganizerWorkspace(userId) {
  const store = await prisma.store.findFirst({ where: { userId, status: "approved" }, select: { id: true, name: true, storeType: true } });
  if (!store) return null;
  const ticketSelect = {
    id: true, ticketCode: true, tierId: true, physicalBatchId: true, price: true, status: true, createdAt: true, userId: true, customerLocation: true, bundleGroupId: true, bundleIndex: true, isBundleFreePass: true,
    ...(process.env.PHYSICAL_TICKETS_ENABLED === "true" ? {
      shortCode: true,
      paymentStatus: true,
      paymentMethod: true,
      paidAt: true,
      voidedAt: true,
      physicalBatch: { select: { tierPriceKes: true, batchNumber: true, label: true, sellerId: true, voidedAt: true } },
      _count: { select: { physicalPaymentAttempts: true } },
    } : {}),
  };
  const [events, orders, coupons] = await Promise.all([
    prisma.event.findMany({ where: { storeId: store.id }, orderBy: { startsAt: "desc" }, include: { sessions: { orderBy: { startsAt: "asc" } }, ticketTiers: true, tickets: { select: ticketSelect }, checkIns: { select: { id: true } }, campaigns: true } }),
    prisma.order.findMany({ where: { storeId: store.id }, select: { id: true, total: true, isPaid: true, status: true, createdAt: true, coupon: true, orderItems: { select: { ticketTierId: true, bundles: { select: { id: true, paidAmountCents: true, status: true } } } } } }),
    prisma.coupon.findMany({ where: { storeId: store.id }, orderBy: { createdAt: "desc" } }),
  ]);
  return { store, events, orders, coupons };
}

export function createOrganizerCampaign(data) { return prisma.eventCampaign.create({ data }); }
export function createOrganizerCoupon(data) { return prisma.coupon.create({ data }); }
export function findOrganizerEvent(eventId, userId) { return prisma.event.findFirst({ where: { id: eventId, store: { userId } }, select: { id: true, storeId: true, productId: true, slug: true, title: true, status: true, archivedAt: true } }); }
export function findOrganizerTier(id, eventId) { return prisma.eventTicketTier.findFirst({ where: { id, eventId }, select: { id: true, isGroupBundle: true } }); }
export function findEventPreference(userId, eventId, storeId) { return Promise.all([prisma.savedEvent.findUnique({ where: { userId_eventId: { userId, eventId } }, select: { id: true, reminderAt: true } }), storeId ? prisma.organizerFollow.findUnique({ where: { userId_storeId: { userId, storeId } }, select: { id: true } }) : null]); }
export function saveEventPreference(userId, eventId, reminderAt) { return prisma.savedEvent.upsert({ where: { userId_eventId: { userId, eventId } }, update: { reminderAt, reminderSentAt: null }, create: { userId, eventId, reminderAt } }); }
export function removeEventPreference(userId, eventId) { return prisma.savedEvent.deleteMany({ where: { userId, eventId } }); }
export function followOrganizer(userId, storeId) { return prisma.organizerFollow.upsert({ where: { userId_storeId: { userId, storeId } }, update: {}, create: { userId, storeId } }); }
export function unfollowOrganizer(userId, storeId) { return prisma.organizerFollow.deleteMany({ where: { userId, storeId } }); }
export function updateOrganizerEvent(eventId, storeId, productId, data) {
  return prisma.$transaction(async (tx) => {
    const event = await tx.event.update({ where: { id: eventId, storeId }, data });
    if (productId) {
      const productData = {};
      if ("title" in data) productData.name = data.title;
      if ("description" in data) productData.description = data.description || "";
      if ("startsAt" in data) productData.eventDate = data.startsAt;
      if ("venue" in data) productData.location = data.venue;
      if (Object.keys(productData).length) {
        await tx.product.update({ where: { id: productId, storeId }, data: productData });
      }
    }
    return event;
  });
}
export function createOrganizerTier(data) { return prisma.eventTicketTier.create({ data }); }
export function updateOrganizerTier(id, eventId, data) { return prisma.eventTicketTier.update({ where: { id, eventId }, data }); }
export function removeOrganizerTier(id, eventId) { return prisma.eventTicketTier.update({ where: { id, eventId }, data: { isActive: false } }); }
export function deleteOrganizerEventRecord(eventId, storeId, productId, actorId) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "id" = ${eventId} FOR UPDATE`;
    const [tickets, orderItems] = await Promise.all([
      tx.ticket.count({ where: { eventId } }),
      productId ? tx.orderItem.count({ where: { productId } }) : 0,
    ]);
    if (tickets > 0 || orderItems > 0) {
      await tx.event.update({
        where: { id: eventId, storeId },
        data: { archivedAt: new Date(), ticketingEnabled: false },
      });
      if (productId) {
        await tx.product.update({ where: { id: productId, storeId }, data: { isAvailable: false } });
      }
      await tx.eventAuditLog.create({
        data: {
          eventId,
          actorId,
          action: "EVENT_ARCHIVED",
          details: { ticketCount: tickets, orderItemCount: orderItems },
        },
      });
      return { id: eventId, archived: true };
    }
    await tx.event.delete({ where: { id: eventId, storeId } });
    if (productId) await tx.product.delete({ where: { id: productId, storeId } });
    return { id: eventId, archived: false };
  });
}
export async function cancelOrganizerEventRecord(eventId, storeId, actorId, reason) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "id" = ${eventId} FOR UPDATE`;
    const event = await tx.event.findFirst({
      where: { id: eventId, storeId },
      select: { id: true, productId: true, status: true },
    });
    if (!event) throw new Error("EVENT_FORBIDDEN");
    if (String(event.status).toUpperCase() === "CANCELLED") {
      return { id: event.id, status: event.status, alreadyCancelled: true, paidOrders: 0, unpaidOrders: 0 };
    }

    await tx.event.update({
      where: { id: event.id },
      data: { status: "CANCELLED", ticketingEnabled: false },
    });
    if (event.productId) {
      await tx.product.update({ where: { id: event.productId }, data: { isAvailable: false } });
    }

    const orders = event.productId
      ? await tx.order.findMany({
        where: { orderItems: { some: { productId: event.productId } } },
        include: { orderItems: true, tickets: true, refunds: true },
        orderBy: { id: "asc" },
      })
      : [];
    let paidOrders = 0;
    let unpaidOrders = 0;
    let pendingRefunds = 0;

    for (const order of orders) {
      const alreadyCancelled = ["CANCELLED", "REFUNDED"].includes(order.status);
      if (order.isPaid) {
        paidOrders += 1;
        const refundableStatuses = ["PENDING", "PROCESSING", "PROCESSED"];
        const cancellationRefunds = order.refunds.filter((refund) => refundableStatuses.includes(refund.status));
        const refundedAmount = cancellationRefunds.reduce((sum, refund) => sum + toMinorUnits(refund.amount), 0n);
        const processedRefundAmount = cancellationRefunds
          .filter((refund) => refund.status === "PROCESSED")
          .reduce((sum, refund) => sum + toMinorUnits(refund.amount), 0n);
        const remainingRefund = toMinorUnits(order.total) - refundedAmount;
        if (remainingRefund > 0n) {
          cancellationRefunds.push(await tx.refund.create({
            data: {
              orderId: order.id,
              userId: order.userId,
              amount: formatMinorUnits(remainingRefund),
              reason,
              status: "PENDING",
            },
          }));
        }
        const pendingRefundsForOrder = cancellationRefunds.filter((refund) => ["PENDING", "PROCESSING"].includes(refund.status));
        if (pendingRefundsForOrder.length) {
          pendingRefunds += 1;
        }
        for (const refund of cancellationRefunds) {
          await recordRefundDebit(tx, refund, { requireEarning: true });
          await adjustCommissionForRefund(tx, { order, refund, actorId, reason });
        }
        if (!alreadyCancelled) {
          for (const ticket of order.tickets) {
            if (ticket.status === "CANCELLED") continue;
            await tx.ticket.update({ where: { id: ticket.id }, data: { status: "CANCELLED" } });
            await tx.eventTicketTier.updateMany({
              where: { id: ticket.tierId, soldCount: { gt: 0 } },
              data: { soldCount: { decrement: 1 } },
            });
          }
          for (const item of order.orderItems.filter((line) => line.productId === event.productId)) {
            await tx.product.updateMany({
              where: { id: item.productId, ticketsSold: { gte: item.quantity } },
              data: { ticketsSold: { decrement: item.quantity } },
            });
          }
        }
        await tx.order.update({
          where: { id: order.id },
          data: {
            status: processedRefundAmount >= toMinorUnits(order.total) ? "REFUNDED" : "CANCELLED",
            paymentExpiresAt: null,
          },
        });
      } else {
        unpaidOrders += 1;
        if (!alreadyCancelled) {
          await tx.order.update({ where: { id: order.id }, data: { status: "CANCELLED", paymentExpiresAt: null } });
          for (const ticket of order.tickets) {
            if (ticket.status === "CANCELLED") continue;
            await tx.ticket.update({ where: { id: ticket.id }, data: { status: "CANCELLED" } });
            await tx.eventTicketTier.updateMany({
              where: { id: ticket.tierId, soldCount: { gt: 0 } },
              data: { soldCount: { decrement: 1 } },
            });
          }
        }
      }
    }

    const reversedCommissions = await reverseEventCommissions(tx, {
      eventId: event.id,
      actorId,
      reason,
    });
    await tx.eventAuditLog.create({
      data: {
        eventId: event.id,
        actorId,
        action: "EVENT_CANCELLED",
        details: { reason, paidOrders, unpaidOrders, pendingRefunds, reversedCommissions },
      },
    });
    return { id: event.id, status: "CANCELLED", paidOrders, unpaidOrders, pendingRefunds, reversedCommissions };
  });
}
export async function createOrganizerEventWithProduct(userId, data) {
  const store = await prisma.store.findFirst({ where: { userId, status: "approved" }, select: { id: true, name: true, status: true, storeType: true } });
  if (!store) throw new Error("ORGANIZER_STORE_REQUIRED");
  return prisma.$transaction(async (tx) => {
    const product = await tx.product.create({ data: { name: data.title, description: data.description, mrp: data.price, price: data.price, images: data.heroImage ? [data.heroImage] : [], videoPreviewUrl: data.promoVideoUrl, category: data.category, subCategory: "Events", type: "IN_PERSON_SESSION", isAvailable: true, eventDate: data.startsAt, maxCapacity: data.capacity, storeId: store.id, location: data.venue } });
    const event = await tx.event.create({ data: { productId: product.id, storeId: store.id, title: data.title, slug: data.slug, description: data.description, venue: data.venue, category: data.category, heroImage: data.heroImage, promoVideoUrl: data.promoVideoUrl, organizerName: store.name, organizerVerified: store.status === "approved", startsAt: data.startsAt, endsAt: data.endsAt, status: data.status, supportEmail: data.supportEmail, ageRestriction: data.ageRestriction, accessibility: data.accessibility, venueRules: data.venueRules, refundPolicy: data.refundPolicy, cancellationPolicy: data.cancellationPolicy, performers: data.performers, ticketingEnabled: true, allowCancellation: true, reminderEnabled: true, calendarIntegration: true } });
    const tier = await tx.eventTicketTier.create({ data: { eventId: event.id, name: data.tierName, description: data.tierDescription, benefits: data.tierBenefits, price: data.price, capacity: data.capacity, saleEndsAt: data.saleEndsAt, isActive: true } });
    return { event, tier, product };
  });
}

export function findEventBySlug(slug) { return prisma.event.findUnique({ where: { slug }, select: { id: true } }); }
export function insertEvent(data) { return prisma.event.create({ data, include: { sessions: true, ticketTiers: true } }); }
export function findEvent(id) { return prisma.event.findUnique({ where: { id }, select: { id: true } }); }
export function findRecentEvents() { return prisma.event.findMany({ take: 100, orderBy: { startsAt: "desc" }, select: { id: true, title: true, startsAt: true } }); }
export function findEventStaff(eventId) { return prisma.eventStaff.findMany({ where: { eventId }, include: { user: { select: { name: true, email: true } } } }); }
export function upsertEventStaff(eventId, userId, role) { return prisma.eventStaff.upsert({ where: { eventId_userId: { eventId, userId } }, update: { role, isActive: true }, create: { eventId, userId, role } }); }
export function disableEventStaff(id) { return prisma.eventStaff.updateMany({ where: { id }, data: { isActive: false } }); }
