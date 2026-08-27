import { inngest } from './client'
import prisma from '../lib/prisma'
import logger from '../lib/logger'

const log = logger.child({ area: 'inngest' });

export const syncUserCreation = inngest.createFunction(
    { 
        id: "sync-user-create",
        triggers: [{ event: 'clerk/user.created' }] 
    },
    async ({ event }) => { 
        const { data } = event;
        
        log.info({ event: 'sync-user-create', data }, 'Inngest trigger received');

        if (!data || !data.id) {
            throw new Error("Aborting: Missing user ID in webhook payload data context.");
        }

        const fullName = [data.first_name, data.last_name].filter(Boolean).join(" ");

        try {
            log.info({ userId: data.id }, 'Writing user record to database');
            
            const newUser = await prisma.user.create({
                data: {
                    id: data.id,
                    email: data.email_addresses?.[0]?.email_address || "",
                    name: fullName || "User",
                    image: data.image_url || data.profile_image_url || null,
                }
            });
            
            log.info({ user: newUser }, 'Database write successful');
            return { success: true, user: newUser };
        } catch (error) {
            log.error({ err: error }, 'Prisma insert failed');
            throw new Error(`Prisma Insert Failed`);
        }
    }
);

export const syncUserUpdation = inngest.createFunction(
    { 
        id: "sync-user-update",
        triggers: [{ event: 'clerk/user.updated' }] 
    },
    async ({ event }) => {
        const { data } = event;
        const fullName = [data.first_name, data.last_name].filter(Boolean).join(" ");

        try {
            await prisma.user.update({
                where: { id: data.id },
                data: {
                    email: data.email_addresses?.[0]?.email_address || "",
                    name: fullName || "User",
                    image: data.image_url || data.profile_image_url || null,
                }
            });
            return { success: true };
        } catch (error) {
            log.error({ err: error }, 'Prisma update failed');
            throw new Error('Prisma Update Failed');
        }
    }
);

export const syncUserDeletion = inngest.createFunction(
    { 
        id: "sync-user-deletion",
        triggers: [{ event: "clerk/user.deleted" }] 
    },
    async ({ event }) => {
        const { data } = event;
        
        try {
          await prisma.user.delete({
            where: { id: data.id }
          });
          return { success: true };
        } catch (error) {
          log.error({ err: error }, 'Prisma deletion failed');
          throw new Error('Prisma Deletion Failed');
        }
    }
);

export const onRentalBookingDecided = inngest.createFunction(
  { id: "rental-booking-decided", triggers: [{ event: "rental/booking.decided" }] },
  async ({ event }) => {
    const { orderId, approved } = event.data;
    if (!orderId || typeof approved !== "boolean") return { success: false, error: "Missing required fields" };

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { user: true, orderItems: { include: { product: true } } },
    });
    if (!order || !["ORDER_PLACED", "CANCELLED"].includes(order.status)) return { success: true, skipped: true };

    if (approved) {
      await prisma.bookingSlot.updateMany({
        where: { orderId: order.id, status: "PENDING" },
        data: { status: "CONFIRMED" },
      });
    } else {
      await prisma.bookingSlot.updateMany({
        where: { orderId: order.id, status: "PENDING" },
        data: { status: "CANCELLED" },
      });
    }

    return { success: true, status: approved ? "slot_confirmed" : "slot_cancelled" };
  }
);

export const sendNotification = inngest.createFunction(
  {
    id: "send-notification",
    retries: 5,
    triggers: [{ event: "notification/send" }],
  },
  async ({ event }) => {
    const { userId, type, title, body } = event.data || {};
    if (!userId || !type || !title || !body) throw new Error("Invalid notification payload");
    const notification = await prisma.notification.create({
      data: { userId, type, title, body },
    });
    return { notificationId: notification.id };
  }
);

// ✅ FIXED: Combined configurations into the 1st argument so the handler function is exactly the 2nd argument.
export const nightlyPriceAlertsEngine = inngest.createFunction(
  { 
    id: "nexa-nightly-price-alerts",
    name: "Nexa Nightly Price Alerts",
    cron: "0 2 * * *" // The cron trigger belongs inside the configuration object
  },
  async ({ step }) => {
    
    const savedProfiles = await step.run("retrieve-active-monitors", async () => {
      return await prisma.savedSearch.findMany({
        include: { user: true },
        orderBy: { lastChecked: "asc" },
        take: 500,
      });
    });

    if (savedProfiles.length === 0) return { message: "No search profiles found to track." };

    const triggeredAlerts = [];

    for (const profile of savedProfiles) {
      // ✅ FIX: step.run results must be returned to a variable if needed outside the scope, and await rules apply.
      const alertResult = await step.run(`evaluate-profile-${profile.id}`, async () => {
        const savedFilters = profile.filters || {};
        const where = {};

        if (Array.isArray(savedFilters.category) && savedFilters.category.length > 0) {
          where.category = { in: savedFilters.category };
        }

        if (Array.isArray(savedFilters.type) && savedFilters.type.length > 0) {
          where.type = { in: savedFilters.type };
        }

        if (savedFilters.priceMin !== undefined) {
          where.price = { ...(where.price || {}), gte: savedFilters.priceMin };
        }

        if (savedFilters.priceMax !== undefined) {
          where.price = { ...(where.price || {}), lte: savedFilters.priceMax };
        }

        if (savedFilters.storeName) {
          where.store = { name: savedFilters.storeName };
        }

        const matchedProducts = await prisma.product.findMany({
          where,
          include: { store: true },
          take: 10,
        });

        const uniqueMatches = Array.from(new Map(matchedProducts.map(m => [m.id, m])).values());
        const validPriceDrops = uniqueMatches.filter(hit => hit.price < hit.mrp);

        await prisma.savedSearch.update({
          where: { id: profile.id },
          data: { lastChecked: new Date() }
        });

        if (validPriceDrops.length > 0 || uniqueMatches.length > 0) {
          return {
            email: profile.user.email,
            userId: profile.userId,
            query: profile.query,
            newMatchesCount: uniqueMatches.length,
            priceDropsCount: validPriceDrops.length,
            items: uniqueMatches.map(m => ({ name: m.name, price: m.price })),
          };
        }
        return null;
      });

      if (alertResult) {
        triggeredAlerts.push(alertResult);
      }
    }

    return { 
      totalEvaluated: savedProfiles.length, 
      alertsGenerated: triggeredAlerts.length,
      dispatchedLogSummary: triggeredAlerts 
    };
  }
);

export const expireUnpaidMpesaOrders = inngest.createFunction(
  {
    id: "expire-unpaid-mpesa-orders",
    name: "Expire Unpaid MPESA Orders",
    cron: "*/30 * * * *"
  },
  async () => {
    const now = new Date();

    const expiredOrders = await prisma.order.findMany({
      where: {
        paymentMethod: "MPESA",
        isPaid: false,
        paymentExpiresAt: { lt: now },
        status: { in: ["ORDER_PLACED", "BOOKING_REQUESTED", "VIEWING_SCHEDULED"] },
      },
      select: { id: true },
      take: 500,
    });

    if (expiredOrders.length === 0) {
      return { expiredCount: 0 };
    }

    const expiredOrderIds = expiredOrders.map(order => order.id);

    await prisma.$transaction(async (tx) => {
      await tx.order.updateMany({
        where: { id: { in: expiredOrderIds } },
        data: {
          status: "EXPIRED",
        },
      });

      await tx.bookingSlot.updateMany({
        where: {
          orderId: { in: expiredOrderIds },
          status: { in: ["PENDING", "CONFIRMED"] },
        },
        data: {
          status: "CANCELLED",
        },
      });
    });

    return {
      expiredCount: expiredOrderIds.length,
      expiredOrderIds,
    };
  }
);

export const expireStaleVotes = inngest.createFunction(
  {
    id: "expire-stale-votes",
    name: "Expire stale pending votes",
    cron: "*/5 * * * *",
  },
  async ({ step }) => {
    const result = await step.run("expire-stale-votes", async () => {
      const now = new Date();
      const staleVotes = await prisma.vote.findMany({
        where: {
          paymentStatus: { in: ["PENDING", "PROCESSING"] },
          paymentExpiresAt: { lte: now },
        },
        select: { id: true, optionId: true, voteCount: true, totalPrice: true, userId: true, pollId: true, phoneNumber: true },
        take: 500,
      });

      if (staleVotes.length === 0) {
        return { expiredCount: 0 };
      }

      await prisma.vote.updateMany({
        where: { id: { in: staleVotes.map((v) => v.id) }, paymentStatus: { in: ["PENDING", "PROCESSING"] } },
        data: { paymentStatus: "EXPIRED", updatedAt: now },
      });

      for (const vote of staleVotes) {
        await prisma.voteAuditLog.create({
          data: {
            voteId: vote.id,
            userId: vote.userId,
            optionId: vote.optionId,
            pollId: vote.pollId,
            action: "VOTE_EXPIRED",
            phoneNumber: vote.phoneNumber,
            amount: vote.totalPrice,
            voteCount: vote.voteCount,
            metadata: { reason: "Payment TTL expired" },
          },
        });
      }

      return { expiredCount: staleVotes.length };
    });

    return result;
  }
);
