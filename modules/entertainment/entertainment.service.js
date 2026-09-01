import { randomUUID } from "crypto";
import qrcode from "qrcode";
import prisma from "@/lib/prisma";
import { buildAccessMetadata } from "./purchase-experience.js";
import { findUser } from "@/modules/identity";
import { disableEventStaff, findEvent, findEventBySlug, findEventStaff, findPublishedEvents, findRecentEvents, insertEvent, upsertEventStaff } from "./entertainment.repository.js";

export function listEvents({ status = "PUBLISHED", limit = 20 } = {}) {
  return findPublishedEvents(status, Math.min(50, Math.max(1, Number(limit) || 20)));
}

export async function getEventStaffAdministration(eventId) {
  const [events, staff] = await Promise.all([findRecentEvents(), eventId ? findEventStaff(eventId) : []]);
  return { events, staff };
}

export async function assignEventStaff(eventId, userId, role) {
  const [event, user] = await Promise.all([findEvent(eventId), findUser(userId, { select: { id: true } })]);
  if (!event || !user) return null;
  return upsertEventStaff(eventId, userId, role);
}

export async function deactivateEventStaff(id) {
  const result = await disableEventStaff(id);
  return result.count > 0;
}

export async function createStandaloneEvent(data) {
  const title = String(data?.title || "").trim();
  const slug = String(data?.slug || "").trim();
  const startsAt = new Date(data?.startsAt);
  if (!title || !slug || Number.isNaN(startsAt.getTime())) throw new Error("title, slug, and valid startsAt are required");
  if (await findEventBySlug(slug)) throw new Error("EVENT_SLUG_EXISTS");
  const endsAt = data?.endsAt ? new Date(data.endsAt) : null;
  if (endsAt && (Number.isNaN(endsAt.getTime()) || endsAt <= startsAt)) throw new Error("endsAt must be after startsAt");
  return insertEvent({
    title, slug, startsAt, endsAt,
    description: data.description || null, venue: data.venue || null,
    status: data.eventStatus || "DRAFT", ticketingEnabled: data.ticketingEnabled ?? true,
  });
}

export async function createEventForProduct(product, extra = {}, db = prisma) {
  if (!product?.id) return null;

  const normalizedTitle = (extra.title || product.name || "Entertainment Event").trim();
  const tierName = extra.ticketTierName || "Standard Admission";
  const tierPrice = extra.ticketTierPrice ?? product.price ?? 0;
  const tierCapacity = extra.ticketTierCapacity ?? product.maxCapacity ?? null;
  const slug = `${normalizedTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 56)}-${product.id.slice(0, 6)}`;
  const startsAt = extra.startsAt || product.eventDate || new Date();
  const endsAt = extra.endsAt || (product.eventDate ? new Date(new Date(product.eventDate).getTime() + 2 * 60 * 60 * 1000) : null);

  const existing = await db.event.findFirst({ where: { productId: product.id } });
  if (existing) {
    return db.event.update({
      where: { id: existing.id },
      data: {
        title: normalizedTitle,
        slug: existing.slug || slug,
        description: extra.description || product.description || existing.description,
        venue: extra.venue || existing.venue,
        startsAt: new Date(startsAt),
        endsAt: endsAt ? new Date(endsAt) : null,
        ticketingEnabled: extra.ticketingEnabled ?? true,
        allowWaitlist: extra.allowWaitlist ?? true,
        allowCancellation: extra.allowCancellation ?? true,
        cancellationPolicy: extra.cancellationPolicy || existing.cancellationPolicy,
        refundPolicy: extra.refundPolicy || existing.refundPolicy,
        reminderEnabled: extra.reminderEnabled ?? true,
        calendarIntegration: extra.calendarIntegration ?? true,
      },
    });
  }

  const event = await db.event.create({
    data: {
      productId: product.id,
      storeId: product.storeId || null,
      title: normalizedTitle,
      slug,
      description: extra.description || product.description || null,
      venue: extra.venue || null,
      startsAt: new Date(startsAt),
      endsAt: endsAt ? new Date(endsAt) : null,
      status: "PUBLISHED",
      ticketingEnabled: extra.ticketingEnabled ?? true,
      allowWaitlist: extra.allowWaitlist ?? true,
      allowCancellation: extra.allowCancellation ?? true,
      cancellationPolicy: extra.cancellationPolicy || "Refunds available up to 24 hours before the event.",
      refundPolicy: extra.refundPolicy || "Tickets are refundable before the event starts if canceled within 24 hours.",
      reminderEnabled: extra.reminderEnabled ?? true,
      calendarIntegration: extra.calendarIntegration ?? true,
      checkInMode: "qr",
    },
  });

  await db.eventTicketTier.create({
    data: {
      eventId: event.id,
      name: tierName,
      description: extra.ticketTierDescription || "General admission",
      price: Number(tierPrice) || 0,
      capacity: tierCapacity ?? null,
      isActive: true,
    },
  });

  return event;
}

export async function createPurchaseEntitlements({ userId, orderId, product, quantity = 1, db = prisma }) {
  if (!product?.id || !orderId) return [];

  const metadata = buildAccessMetadata(product, quantity);
  const created = [];

  if (product.type === "IN_PERSON_SESSION" || product.type === "LIVE_STREAM_EVENT") {
    const event = await createEventForProduct(product, {
      title: product.name,
      venue: product.location || null,
      startsAt: product.eventDate || new Date(),
      description: product.description,
      ticketingEnabled: true,
      allowWaitlist: product.maxCapacity ? true : false,
      allowCancellation: true,
      cancellationPolicy: "Refunds available up to 24 hours before the event.",
      refundPolicy: "Ticket exchanges are allowed before the event starts.",
      reminderEnabled: true,
      calendarIntegration: true,
    }, db);

    if (event) {
      let tier = await db.eventTicketTier.findFirst({ where: { eventId: event.id, name: "Standard Admission" } });
      if (!tier) {
        tier = await db.eventTicketTier.create({
          data: {
            eventId: event.id,
            name: "Standard Admission",
            description: "General admission entry",
            price: product.price,
            capacity: product.maxCapacity ?? null,
          },
        });
      }

      const existingTickets = await db.ticket.findMany({
        where: { eventId: event.id, orderId },
        select: { id: true, ticketCode: true, status: true },
        take: quantity,
      });
      if (existingTickets.length >= quantity) {
        return existingTickets;
      }

      const maxCapacity = Number(product.maxCapacity || 0);
      const sold = await db.ticket.count({ where: { eventId: event.id } });
      const available = maxCapacity > 0 ? maxCapacity - sold : Number.MAX_SAFE_INTEGER;
      if (maxCapacity > 0 && available < quantity - existingTickets.length) {
        await db.eventWaitlistEntry.create({
          data: {
            eventId: event.id,
            userId,
            email: "waitlist@local.invalid",
            status: "WAITING",
          },
        });
        return existingTickets;
      }

      for (let index = 0; index < quantity - existingTickets.length; index += 1) {
        const ticketCode = randomUUID().slice(0, 12).toUpperCase();
        const qrPayload = `https://nexafriqa.com/check-in/${ticketCode}`;
        const qrCode = await qrcode.toDataURL(qrPayload);
        const ticket = await db.ticket.create({
          data: {
            eventId: event.id,
            tierId: tier.id,
            orderId,
            userId,
            ticketCode,
            price: product.price,
            seatLabel: existingTickets.length + index === 0 ? "General Admission" : `Seat ${existingTickets.length + index + 1}`,
            qrCode,
            status: "ACTIVE",
          },
        });
        created.push(ticket);
      }
      return [...existingTickets, ...created];
    }
  }

  if (product.type === "SUBSCRIPTION") {
    if (!product.storeId) {
      return created;
    }

    const store = await prisma.store.findUnique({ where: { id: product.storeId }, select: { id: true } });
    if (!store) {
      return created;
    }

    const planSlug = `${(product.name || "subscription").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}-${product.id.slice(0, 6)}`;
    let plan = await prisma.subscriptionPlan.findFirst({ where: { slug: planSlug } });
    if (!plan) {
      plan = await prisma.subscriptionPlan.create({
        data: {
          storeId: store.id,
          name: product.name || "Premium Access",
          slug: planSlug,
          description: product.description || "Subscription access",
          price: product.price,
          currency: "KES",
          interval: "month",
          trialDays: 7,
          renewalMode: "auto",
          isActive: true,
        },
      });
    }

    await prisma.userSubscription.create({
      data: {
        userId,
        planId: plan.id,
        status: "ACTIVE",
        startsAt: new Date(),
        endsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        trialEndsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        renewalCount: 0,
      },
    });
  }

  await prisma.accessGrant.create({
    data: {
      userId,
      productId: product.id,
      entitlementType: metadata.entitlementType,
      grantKey: randomUUID(),
      expiresAt: metadata.expiresAt || null,
      accessLimit: metadata.accessLimit || 1,
      unlockedAt: new Date(),
    },
  });

  return created;
}
