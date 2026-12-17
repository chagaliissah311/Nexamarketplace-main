import { randomBytes } from "node:crypto";
import prisma from "@/lib/prisma";
import { verifyContestantReferral } from "@/lib/contestantAttribution";

const EXCLUDED_ORDER_STATUSES = ["CANCELLED", "EXPIRED", "REFUNDED", "DISPUTED", "REQUIRES_REVIEW"];

export function normalizeContestantCode(value) {
  const code = String(value || "").trim().toUpperCase();
  return /^[A-Z0-9_-]{3,32}$/.test(code) ? code : "";
}

export function generateContestantReferralCode(name, suffix = randomBytes(4).toString("hex")) {
  const stem = String(name || "contestant")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 15) || "CONTESTANT";
  const token = String(suffix).replace(/[^a-f0-9]/gi, "").slice(0, 8).toUpperCase().padEnd(8, "0");
  return `TALENT-${stem}-${token}`;
}

function isReferralCodeCollision(error) {
  if (error?.code !== "P2002") return false;
  const target = Array.isArray(error.meta?.target) ? error.meta.target : [error.meta?.target];
  return target.some((field) => String(field || "").includes("referralCode"));
}

export async function listContestantEvents() {
  return prisma.event.findMany({
    where: { ticketingEnabled: true },
    select: { id: true, title: true, slug: true, status: true, startsAt: true },
    orderBy: [{ startsAt: "desc" }, { title: "asc" }],
    take: 200,
  });
}

export async function listEventContestants(eventId) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { id: true, title: true, slug: true, status: true },
  });
  if (!event) throw new Error("CONTESTANT_EVENT_NOT_FOUND");

  const contestants = await prisma.eventContestant.findMany({
    where: { eventId },
    orderBy: [{ createdAt: "desc" }, { name: "asc" }],
    include: {
      orders: {
        where: {
          isPaid: true,
          status: { notIn: EXCLUDED_ORDER_STATUSES },
          orderItems: { some: { product: { event: { is: { id: eventId } } } } },
        },
        select: {
          id: true,
          tickets: {
            where: { eventId, status: "ACTIVE" },
            select: { price: true },
          },
        },
      },
    },
  });

  return {
    event,
    contestants: contestants.map(({ orders, ...contestant }) => {
      const tickets = orders.flatMap((order) => order.tickets);
      return {
        ...contestant,
        orderCount: orders.length,
        paidTicketCount: tickets.filter((ticket) => Number(ticket.price) > 0).length,
        freeTicketCount: tickets.filter((ticket) => Number(ticket.price) <= 0).length,
        issuedTicketCount: tickets.length,
      };
    }).sort((left, right) => right.paidTicketCount - left.paidTicketCount || right.orderCount - left.orderCount || left.name.localeCompare(right.name)),
  };
}

async function findActiveTicketEvent(eventId) {
  const event = await prisma.event.findFirst({
    where: { id: eventId, ticketingEnabled: true },
    select: { id: true },
  });
  if (!event) throw new Error("CONTESTANT_EVENT_NOT_FOUND");
}

export async function createEventContestant(input) {
  await findActiveTicketEvent(input.eventId);
  const data = {
    eventId: input.eventId,
    name: String(input.name).trim().slice(0, 160),
    email: String(input.email).trim().toLowerCase().slice(0, 320),
    phone: input.phone ? String(input.phone).trim().slice(0, 40) : null,
    createdByUserId: input.createdByUserId || null,
  };

  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      return await prisma.eventContestant.create({
        data: { ...data, referralCode: generateContestantReferralCode(data.name) },
      });
    } catch (error) {
      if (!isReferralCodeCollision(error)) throw error;
    }
  }
  throw new Error("CONTESTANT_CODE_GENERATION_FAILED");
}

export async function updateEventContestant({ eventId, contestantId, isActive, regenerateCode = false }) {
  const current = await prisma.eventContestant.findFirst({
    where: { id: contestantId, eventId },
    select: { id: true, name: true },
  });
  if (!current) throw new Error("CONTESTANT_NOT_FOUND");

  if (!regenerateCode) {
    return prisma.eventContestant.update({
      where: { id: contestantId },
      data: { isActive },
    });
  }

  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      return await prisma.eventContestant.update({
        where: { id: contestantId },
        data: { referralCode: generateContestantReferralCode(current.name) },
      });
    } catch (error) {
      if (!isReferralCodeCollision(error)) throw error;
    }
  }
  throw new Error("CONTESTANT_CODE_GENERATION_FAILED");
}

export async function findActiveContestantReferral({ eventSlug, referralCode }) {
  const code = normalizeContestantCode(referralCode);
  if (!code) return null;
  return prisma.eventContestant.findFirst({
    where: {
      referralCode: code,
      isActive: true,
      event: { is: { slug: eventSlug, status: "PUBLISHED", ticketingEnabled: true } },
    },
    select: { id: true, eventId: true, referralCode: true },
  });
}

export async function resolveContestantAttribution({ eventId, referralTokens = [] }) {
  for (const candidate of referralTokens) {
    const token = verifyContestantReferral(candidate);
    if (!token || token.eventId !== eventId) continue;
    const contestant = await prisma.eventContestant.findFirst({
      where: {
        id: token.contestantId,
        eventId,
        referralCode: token.code,
        isActive: true,
      },
      select: { id: true, referralCode: true },
    });
    if (contestant) return contestant;
  }
  return null;
}
