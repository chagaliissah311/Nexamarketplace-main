import { findUserAccess } from "./access.repository.js";
import prisma from "@/lib/prisma";
import { createPurchaseEntitlements } from "@/modules/entertainment/index.js";
import { reconcilePendingMpesaOrdersForUser, reconcilePendingPesapalOrdersForUser } from "@/modules/payments/index.js";
import logger from "@/lib/logger";
import { createTicketQrCode } from "@/lib/ticketQr";

const log = logger.child({ module: "access" });

async function repairMissingEventEntitlements(userId) {
  try {
    const paidOrders = await prisma.order.findMany({
      where: {
        userId,
        isPaid: true,
        orderItems: { some: { product: { type: { in: ["IN_PERSON_SESSION", "LIVE_STREAM_EVENT"] } } } },
      },
      select: {
        id: true,
        orderItems: {
          select: { quantity: true, product: true, ticketTierId: true, attendeeData: true },
        },
      },
    });

    for (const order of paidOrders) {
      for (const item of order.orderItems) {
        if (!item.product) continue;
        await prisma.$transaction((tx) => createPurchaseEntitlements({
          userId,
          orderId: order.id,
          product: item.product,
          quantity: item.quantity,
          ticketTierId: item.ticketTierId,
          attendeeData: item.attendeeData,
          db: tx,
        })).catch((error) => {
          if (error?.message !== "EVENT_DELETED") throw error;
        });
      }
    }
  } catch (error) {
    log.warn({ err: error, userId }, "Access entitlement repair failed; returning existing access");
  }
}

export async function getUserAccessLibrary(userId) {
  await Promise.allSettled([
    reconcilePendingPesapalOrdersForUser(userId),
    reconcilePendingMpesaOrdersForUser(userId),
  ]);
  await repairMissingEventEntitlements(userId);
  const [grants, tickets, subscriptions] = await findUserAccess(userId);
  const refreshedTickets = await Promise.all(tickets.map(async (ticket) => ({ ...ticket, qrCode: await createTicketQrCode(ticket.ticketCode) })));
  return { grants, tickets: refreshedTickets, subscriptions };
}
