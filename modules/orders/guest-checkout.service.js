import { createHash, randomBytes } from "node:crypto";
import prisma from "@/lib/prisma";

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
    },
  });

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
