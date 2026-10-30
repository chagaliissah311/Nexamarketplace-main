import { createHash, randomBytes } from "node:crypto";
import prisma from "@/lib/prisma";
import { sendGuestTicketAccessEmail } from "@/lib/ticketEmail";

export const GUEST_TICKET_ACCESS_COOKIE = "nexa_guest_ticket_access";
export const GUEST_TICKET_ACCESS_TTL_SECONDS = 60 * 60 * 24 * 365;

export function isGuestTicketCheckoutEnabled() {
  return process.env.ENABLE_GUEST_TICKET_CHECKOUT !== "false";
}

export function createGuestTicketAccessToken() {
  return randomBytes(32).toString("base64url");
}

export function hashGuestTicketAccessToken(token) {
  return createHash("sha256").update(String(token || "")).digest("hex");
}

export function getGuestTicketAccessExpiry(eventStartsAt, now = new Date()) {
  const defaultExpiry = new Date(now.getTime() + GUEST_TICKET_ACCESS_TTL_SECONDS * 1000);
  if (!eventStartsAt) return defaultExpiry;
  const eventExpiry = new Date(new Date(eventStartsAt).getTime() + 30 * 24 * 60 * 60 * 1000);
  return eventExpiry > defaultExpiry ? eventExpiry : defaultExpiry;
}

export async function findGuestCheckoutByRequestId(requestId) {
  return prisma.guestCheckout.findUnique({
    where: { requestId },
    select: { id: true, tokenHash: true, expiresAt: true, name: true, email: true },
  });
}

export async function getGuestCheckoutByToken(token) {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const tokenHash = hashGuestTicketAccessToken(token);
  return prisma.guestCheckout.findFirst({
    where: { tokenHash, expiresAt: { gt: new Date() } },
    select: { id: true, name: true, email: true, expiresAt: true },
  });
}

async function rotateGuestTicketAccess(checkout, origin) {
  const token = createGuestTicketAccessToken();
  const tokenHash = hashGuestTicketAccessToken(token);
  const updated = await prisma.guestCheckout.updateMany({
    where: { id: checkout.id, tokenHash: checkout.tokenHash, expiresAt: { gt: new Date() } },
    data: { tokenHash },
  });
  if (updated.count !== 1) throw new Error("GUEST_TICKET_ACCESS_CHANGED");

  const accessUrl = new URL("/guest/tickets", origin);
  accessUrl.hash = token;
  return { accessUrl: accessUrl.toString(), tokenHash };
}

async function rotateGuestTicketAccessAndEmail(checkout, email, origin) {
  const { accessUrl, tokenHash } = await rotateGuestTicketAccess(checkout, origin);
  try {
    const delivery = await sendGuestTicketAccessEmail({
      to: email,
      attendeeName: checkout.name,
      accessUrl,
    });
    if (!delivery.queued || delivery.provider === "stub") {
      throw new Error("GUEST_TICKET_ACCESS_EMAIL_UNAVAILABLE");
    }
  } catch (error) {
    await prisma.guestCheckout.updateMany({
      where: { id: checkout.id, tokenHash },
      data: { tokenHash: checkout.tokenHash },
    });
    throw error;
  }
}

export async function recoverGuestTicketAccess(email, origin) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const checkouts = await prisma.guestCheckout.findMany({
    where: { email: normalizedEmail, expiresAt: { gt: new Date() } },
    select: { id: true, tokenHash: true, name: true, email: true },
    orderBy: { createdAt: "desc" },
  });
  let sentCount = 0;

  for (const checkout of checkouts) {
    try {
      await rotateGuestTicketAccessAndEmail(checkout, checkout.email, origin);
    } catch (error) {
      if (error.message === "GUEST_TICKET_ACCESS_CHANGED") continue;
      throw error;
    }
    sentCount += 1;
  }

  return { sentCount };
}

export async function createGuestTicketRecoveryLinkForAdmin({ orderId, origin }) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      isPaid: true,
      status: true,
      guestCheckout: {
        select: { id: true, tokenHash: true, name: true, phone: true, expiresAt: true },
      },
      orderItems: { select: { product: { select: { type: true } } } },
    },
  });

  if (!order) throw new Error("ORDER_NOT_FOUND");
  if (!order.isPaid || ["CANCELLED", "EXPIRED", "REFUNDED", "DISPUTED", "REQUIRES_REVIEW"].includes(order.status)) {
    throw new Error("ORDER_NOT_ELIGIBLE_FOR_TICKET_RECOVERY");
  }
  if (!order.guestCheckout || !order.orderItems.length ||
    order.orderItems.some((item) => !["IN_PERSON_SESSION", "LIVE_STREAM_EVENT"].includes(item.product?.type))) {
    throw new Error("ORDER_NOT_GUEST_TICKET_ORDER");
  }
  if (order.guestCheckout.expiresAt <= new Date()) throw new Error("GUEST_TICKET_ACCESS_EXPIRED");
  if (!order.guestCheckout.phone?.trim()) throw new Error("GUEST_TICKET_PHONE_UNAVAILABLE");

  const { accessUrl } = await rotateGuestTicketAccess(order.guestCheckout, origin);
  return { orderId: order.id, phone: order.guestCheckout.phone.trim(), accessUrl };
}

function isTicketOrder(order) {
  return order.orderItems.length > 0 && order.orderItems.every((item) =>
    ["IN_PERSON_SESSION", "LIVE_STREAM_EVENT"].includes(item.product?.type)
  );
}

export async function authorizeGuestTicketOrders(token, orderIds) {
  const checkout = await getGuestCheckoutByToken(token);
  if (
    !checkout ||
    !Array.isArray(orderIds) ||
    orderIds.length === 0 ||
    orderIds.some((id) => typeof id !== "string" || !id.trim()) ||
    new Set(orderIds).size !== orderIds.length
  ) return null;

  const orders = await prisma.order.findMany({
    where: { id: { in: orderIds }, guestCheckoutId: checkout.id },
    include: { orderItems: { include: { product: { select: { type: true } } } } },
  });
  if (orders.length !== orderIds.length || orders.some((order) => !isTicketOrder(order))) return null;
  return { ...checkout, orders };
}

export async function listGuestTicketAccess(token) {
  const checkout = await getGuestCheckoutByToken(token);
  if (!checkout) return null;

  const orders = await prisma.order.findMany({
    where: { guestCheckoutId: checkout.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      status: true,
      isPaid: true,
      total: true,
      paymentMethod: true,
      createdAt: true,
      tickets: {
        where: { status: { in: ["ACTIVE", "USED"] } },
        orderBy: { createdAt: "asc" },
        select: {
          ticketCode: true,
          status: true,
          qrCode: true,
          attendeeName: true,
          attendeeEmail: true,
          price: true,
          event: { select: { title: true, startsAt: true, venue: true } },
          tier: { select: { name: true } },
        },
      },
      orderItems: {
        select: {
          ticketTierId: true,
          quantity: true,
          attendeeData: true,
          product: { select: { event: { select: { id: true } } } },
        },
      },
    },
  });

  const eventIds = [...new Set(orders.flatMap((order) =>
    order.orderItems.map((item) => item.product?.event?.id).filter(Boolean)
  ))];
  const attendeeEmails = [...new Set([
    checkout.email,
    ...orders.flatMap((order) => order.orderItems.map((item) => item.attendeeData?.email)),
  ].filter((email) => typeof email === "string" && email.trim()).map((email) => email.trim().toLowerCase()))];

  if (eventIds.length && attendeeEmails.length) {
    const unlinkedTickets = await prisma.ticket.findMany({
      where: {
        orderId: null,
        eventId: { in: eventIds },
        attendeeEmail: { in: attendeeEmails, mode: "insensitive" },
        status: { in: ["ACTIVE", "USED"] },
      },
      orderBy: { createdAt: "asc" },
      select: {
        eventId: true,
        tierId: true,
        ticketCode: true,
        status: true,
        qrCode: true,
        attendeeName: true,
        attendeeEmail: true,
        price: true,
        event: { select: { title: true, startsAt: true, venue: true } },
        tier: { select: { name: true } },
      },
    });

    for (const ticket of unlinkedTickets) {
      const matchingOrder = orders.find((order) => order.orderItems.some((item) =>
        item.product?.event?.id === ticket.eventId && (!item.ticketTierId || item.ticketTierId === ticket.tierId)
      ));
      if (matchingOrder && !matchingOrder.tickets.some((existing) => existing.ticketCode === ticket.ticketCode)) {
        matchingOrder.tickets.push(ticket);
      }
    }
  }

  return {
    buyerName: checkout.name,
    expiresAt: checkout.expiresAt,
    orders: orders.map((order) => ({
      id: order.id,
      status: order.status,
      isPaid: order.isPaid,
      total: Number(order.total),
      paymentMethod: order.paymentMethod,
      createdAt: order.createdAt,
      tickets: order.tickets.map((ticket) => ({
        ...ticket,
        price: Number(ticket.price),
      })),
    })),
  };
}
