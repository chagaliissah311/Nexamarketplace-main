import { inngest } from './client'
import prisma from '../lib/prisma'
import logger from '../lib/logger'
import { sendGroupBundleTicketEmail, sendTicketEmail } from '../lib/ticketEmail.js'
import { fulfillPaidOrder } from '../modules/orders/order-fulfillment.js'
import { runStaleMpesaDonationReconciliation } from '../modules/fundraising/index.js'
import { emailFundraisingDonationReceipt as sendFundraisingReceipt, processDueRecurringDonationPlans, sendRecurringDonationReminders,
  sendFundraisingDonationConfirmationSms, collectFundraisingMilestonesForDonation, sendFundraisingMilestoneEmail,
  listFundraisingCampaignUpdateRecipients, sendFundraisingCampaignUpdateEmail } from '../modules/fundraising/index.js'
import { indexRentalAvailability, notifyAvailabilityWatchBatch, processRentalAvailabilityReminderBatch } from '../modules/rentals/rental-events.service.js'
import { expireStayHolds, reconcileStaleMpesaStayAttempts, sendStayBookingConfirmation } from '../modules/stays/index.js'
import { verifyStkPayment } from '../lib/mpesaStkQuery.js'
import { releaseDueCommissions } from '../modules/ambassadors/index.js'
import { reconcileStalePhysicalTicketPayments, verifyPhysicalTicketPaymentAttempt } from '../modules/ticketing/index.js'
import { sendBookingNotifications } from '../modules/notifications/index.js'

const log = logger.child({ area: 'inngest' });

export const expireStayPaymentHolds = inngest.createFunction(
  { id: "expire-stay-payment-holds", retries: 3, triggers: [{ cron: "*/30 * * * *" }, { event: "stay/holds.expire" }] },
  async ({ step }) => {
    const result = await step.run("expire-stay-holds-batch", () => expireStayHolds({ take: 50 }));
    if (result.hasMore) await step.sendEvent("queue-next-stay-expiry-batch", { name: "stay/holds.expire" });
    return result;
  },
);

export const confirmStayBookingEmail = inngest.createFunction(
  { id: "send-stay-booking-confirmation", retries: 5, triggers: [{ event: "stay/booking.confirmed" }] },
  async ({ event, step }) => {
    const bookingId = event.data?.bookingId;
    if (!bookingId) throw new Error("Missing stay booking ID");
    return step.run(`send-stay-confirmation-${bookingId}`, () => sendStayBookingConfirmation(bookingId));
  },
);

export const reconcileStaleStayPayments = inngest.createFunction(
  { id: "reconcile-stale-mpesa-stay-payments", retries: 2, triggers: [{ cron: "*/30 * * * *" }, { event: "stay/payments.reconcile" }] },
  async ({ step }) => {
    const result = await step.run("reconcile-stale-mpesa-stay-attempts", () => reconcileStaleMpesaStayAttempts({ verifyPayment: verifyStkPayment, take: 10 }));
    if (result.hasMore) await step.sendEvent("queue-next-stay-payment-reconciliation-batch", { name: "stay/payments.reconcile" });
    return result;
  },
);

export const reconcilePhysicalTicketPayments = inngest.createFunction(
  {
    id: "reconcile-physical-ticket-payments",
    retries: 2,
    triggers: [
      { cron: "*/30 * * * *" },
      { event: "physical-ticket/payment.verify" },
    ],
  },
  async ({ event, step }) => {
    if (process.env.PHYSICAL_TICKETS_ENABLED !== "true") return { disabled: true };
    const attemptId = event.data?.attemptId;
    if (typeof attemptId === "string" && attemptId.length <= 128) {
      return step.run(`verify-physical-ticket-attempt-${attemptId}`, () =>
        verifyPhysicalTicketPaymentAttempt(attemptId)
      );
    }
    return step.run("reconcile-stale-physical-ticket-attempts", () =>
      reconcileStalePhysicalTicketPayments({ take: 10 })
    );
  },
);

export const reindexRentalAvailability = inngest.createFunction(
  { id: "reindex-rental-availability", retries: 5, triggers: [{ event: "rental/availability.reindex" }] },
  async ({ event, step }) => {
    const productId = event.data?.productId;
    if (!productId) throw new Error("Missing rental product ID for Algolia reindex");
    return step.run(`reindex-rental-availability-${productId}`, () => indexRentalAvailability(productId));
  },
);

export const notifyRentalAvailabilityWatches = inngest.createFunction(
  { id: "notify-rental-availability-watches", retries: 5, triggers: [{ event: "rental/availability.notify" }] },
  async ({ event, step }) => {
    const productId = event.data?.productId;
    if (!productId) throw new Error("Missing rental product ID for availability notification");
    const result = await step.run(`notify-rental-availability-batch-${productId}`, () => notifyAvailabilityWatchBatch(productId));
    if (result.hasMore) await step.sendEvent(`queue-next-rental-availability-batch-${productId}`, { name: "rental/availability.notify", data: { productId } });
    return result;
  },
);

export const remindStaleRentalAvailability = inngest.createFunction(
  { id: "remind-stale-rental-availability", retries: 3, triggers: [{ cron: "0 7 * * *" }] },
  async ({ step }) => step.run("process-rental-availability-reminders", () => processRentalAvailabilityReminderBatch()),
);

export const emailFundraisingDonationReceipt = inngest.createFunction(
  { id: "email-fundraising-donation-receipt", retries: 5, triggers: [{ event: "fundraising/donation.confirmed" }] },
  async ({ event, step }) => {
    const donationId = event.data?.donationId;
    if (!donationId) throw new Error("Missing donation ID for receipt delivery");
    return step.run(`email-fundraising-receipt-${donationId}`, () => sendFundraisingReceipt(donationId));
  },
);

export const smsFundraisingDonationConfirmation = inngest.createFunction(
  { id: "sms-fundraising-donation-confirmation", retries: 5, triggers: [{ event: "fundraising/donation.confirmed" }] },
  async ({ event, step }) => {
    const donationId = event.data?.donationId;
    if (!donationId) throw new Error("Missing donation ID for SMS confirmation");
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://nexaafriqa.com";
    return step.run(`sms-fundraising-confirmation-${donationId}`, () => sendFundraisingDonationConfirmationSms(donationId, baseUrl));
  },
);

export const emailFundraisingMilestoneNotifications = inngest.createFunction(
  { id: "email-fundraising-milestone-notifications", retries: 5, triggers: [{ event: "fundraising/donation.confirmed" }] },
  async ({ event, step }) => {
    const donationId = event.data?.donationId;
    if (!donationId) throw new Error("Missing donation ID for milestone notification");
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://nexaafriqa.com";
    const milestones = await step.run(`collect-fundraising-milestones-${donationId}`, () => collectFundraisingMilestonesForDonation(donationId));
    const sentMilestones = [];
    for (const notice of milestones) {
      sentMilestones.push(await step.run(`email-fundraising-milestone-${notice.id}`, () => sendFundraisingMilestoneEmail(notice, baseUrl)));
    }
    return { milestones: sentMilestones };
  },
);

export const emailFundraisingCampaignUpdate = inngest.createFunction(
  { id: "email-fundraising-campaign-update", retries: 5, triggers: [{ event: "fundraising/campaign.update.published" }] },
  async ({ event, step }) => {
    const updateId = event.data?.updateId;
    if (!updateId) throw new Error("Missing campaign update ID");
    const { update, emails } = await step.run(`fundraising-update-recipients-${updateId}`, () => listFundraisingCampaignUpdateRecipients(updateId));
    if (!update) return { sent: 0, skipped: true };
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://nexaafriqa.com";
    for (let index = 0; index < emails.length; index += 1) {
      await step.run(`fundraising-update-${updateId}-recipient-${index}`, () => sendFundraisingCampaignUpdateEmail({ email: emails[index], update, baseUrl }));
    }
    return { sent: emails.length };
  },
);

export const remindUpcomingFundraisingRecurringDonations = inngest.createFunction(
  { id: "remind-upcoming-fundraising-recurring-donations", retries: 3, triggers: [{ cron: "0 * * * *" }] },
  async ({ step }) => sendRecurringDonationReminders({
    step,
    baseUrl: process.env.NEXT_PUBLIC_BASE_URL || "https://nexaafriqa.com",
  }),
);

export const processDueFundraisingRecurringDonations = inngest.createFunction(
  { id: "process-due-fundraising-recurring-donations", retries: 3, triggers: [{ cron: "*/15 * * * *" }] },
  async ({ step }) => processDueRecurringDonationPlans({
    step,
    origin: process.env.NEXT_PUBLIC_BASE_URL || "https://nexaafriqa.com",
  }),
);

export const fulfillPaidOrders = inngest.createFunction(
  { id: "fulfill-paid-orders", name: "Fulfill paid orders", retries: 5, triggers: [{ event: "order/payment.confirmed" }] },
  async ({ event, step }) => {
    const orderIds = [...new Set((event.data?.orderIds || []).filter(Boolean))];
    for (const orderId of orderIds) {
      const tickets = await step.run(`fulfill-order-${orderId}`, () => fulfillPaidOrder(orderId));
      if (!tickets.length) continue;
      // Separate durable steps keep email retries from repeating fulfillment.
      await step.run(`email-tickets-${orderId}`, async () => {
        const activeTickets = await prisma.ticket.findMany({
          where: { orderId, status: "ACTIVE" },
          include: {
            event: { include: { store: { include: { user: true } } } },
            tier: true,
            user: true,
            order: { select: { guestCheckoutId: true, store: { select: { email: true, user: { select: { email: true } } } } } },
          },
        });
        const bundleTickets = new Map();
        const ordinaryTickets = [];
        for (const ticket of activeTickets) {
          if (!ticket.bundleGroupId) {
            ordinaryTickets.push(ticket);
            continue;
          }
          if (!bundleTickets.has(ticket.bundleGroupId)) bundleTickets.set(ticket.bundleGroupId, []);
          bundleTickets.get(ticket.bundleGroupId).push(ticket);
        }
        for (const ticket of ordinaryTickets) {
          const recipient = ticket.attendeeEmail || ticket.user?.email;
          if (!recipient) continue;
          await sendTicketEmail({
            to: recipient, attendeeName: ticket.attendeeName || ticket.user?.name || "Guest",
            eventTitle: ticket.event?.title || "Event ticket", ticketCode: ticket.ticketCode,
            ticketTier: ticket.tier?.name || "Standard Admission", eventDate: ticket.event?.startsAt ? new Date(ticket.event.startsAt).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" }) : "To be confirmed",
            venue: ticket.event?.venue || "Venue to be confirmed", qrCodeUrl: ticket.qrCode,
            receiptUrl: ticket.order?.guestCheckoutId
              ? `${process.env.NEXT_PUBLIC_BASE_URL || "https://nexaafriqa.com"}/guest/tickets`
              : `https://nexaafriqa.com/orders?ticket=${ticket.ticketCode}`,
            ticketAccessUrl: ticket.order?.guestCheckoutId
              ? `${process.env.NEXT_PUBLIC_BASE_URL || "https://nexaafriqa.com"}/guest/tickets`
              : undefined,
            guestCheckout: Boolean(ticket.order?.guestCheckoutId),
            event: ticket.event,
          });
          const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://nexaafriqa.com";
          await sendBookingNotifications({
            bookingType: "ticket",
            bookingId: ticket.ticketCode,
            customerEmail: recipient,
            customerName: ticket.attendeeName || ticket.user?.name,
            vendorEmail: ticket.event?.store?.email || ticket.event?.store?.user?.email || ticket.order?.store?.email || ticket.order?.store?.user?.email,
            title: ticket.event?.title || "Event ticket",
            reference: ticket.ticketCode,
            typeLabel: "Event ticket",
            dateLabel: ticket.event?.startsAt ? new Date(ticket.event.startsAt).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" }) : "To be confirmed",
            amountLabel: ticket.tier?.price != null ? `KES ${ticket.tier.price}` : "Paid",
            currency: "KES",
            paymentStatus: "CONFIRMED",
            customerUrl: ticket.order?.guestCheckoutId ? `${baseUrl}/guest/tickets` : `${baseUrl}/orders?ticket=${ticket.ticketCode}`,
            vendorUrl: `${baseUrl}/organizer/dashboard`,
            adminUrl: `${baseUrl}/admin/orders`,
          });
        }
        const groupsByRecipient = new Map();
        for (const [bundleGroupId, tickets] of bundleTickets) {
          const first = tickets[0];
          const recipient = first.attendeeEmail || first.user?.email;
          if (!recipient) continue;
          const key = `${recipient.toLowerCase()}:${first.eventId}`;
          if (!groupsByRecipient.has(key)) groupsByRecipient.set(key, { recipient, first, groups: [] });
          groupsByRecipient.get(key).groups.push({ bundleGroupId, tickets });
        }
        for (const { recipient, first, groups } of groupsByRecipient.values()) {
          const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://nexaafriqa.com";
          const ticketAccessUrl = first.order?.guestCheckoutId
            ? `${baseUrl}/guest/tickets`
            : `${baseUrl}/orders?ticket=${first.ticketCode}`;
          await sendGroupBundleTicketEmail({
            to: recipient,
            attendeeName: first.attendeeName || first.user?.name || "Guest",
            eventTitle: first.event?.title || "Event ticket",
            eventDate: first.event?.startsAt ? new Date(first.event.startsAt).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" }) : "To be confirmed",
            venue: first.event?.venue || "Venue to be confirmed",
            bundleGroups: groups,
            ticketAccessUrl,
            event: first.event,
          });
          await sendBookingNotifications({
            bookingType: "ticket-bundle",
            bookingId: orderId,
            customerEmail: null,
            customerName: first.attendeeName || first.user?.name,
            vendorEmail: first.event?.store?.email || first.event?.store?.user?.email || first.order?.store?.email || first.order?.store?.user?.email,
            title: first.event?.title || "Event ticket bundle",
            reference: orderId,
            typeLabel: "Event ticket bundle",
            dateLabel: first.event?.startsAt ? new Date(first.event.startsAt).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" }) : "To be confirmed",
            amountLabel: `${groups.length} group bundle${groups.length === 1 ? "" : "s"}`,
            currency: "KES",
            paymentStatus: "CONFIRMED",
            customerUrl: ticketAccessUrl,
            vendorUrl: `${baseUrl}/organizer/dashboard`,
            adminUrl: `${baseUrl}/admin/orders`,
          });
        }
      });
    }
    return { fulfilledOrderIds: orderIds };
  },
);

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
    triggers: [{ cron: "0 2 * * *" }],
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
    triggers: [{ cron: "*/30 * * * *" }],
  },
  async () => {
    const now = new Date();

    const expiredOrders = await prisma.order.findMany({
      where: {
        paymentMethod: { in: ["MPESA", "PESAPAL"] },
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

export const releaseDueAmbassadorCommissions = inngest.createFunction(
  {
    id: "release-due-ambassador-commissions",
    name: "Approve commissions after event end",
    retries: 3,
    triggers: [{ cron: "*/30 * * * *" }],
  },
  async ({ step }) => step.run("approve-due-ambassador-commissions", () => releaseDueCommissions()),
);

export const expireStaleVotes = inngest.createFunction(
  {
    id: "expire-stale-votes",
    name: "Expire stale pending votes",
    triggers: [{ cron: "*/30 * * * *" }],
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

export const reconcileStaleFundraisingDonations = inngest.createFunction(
  {
    id: "reconcile-stale-fundraising-donations",
    name: "Reconcile stale fundraising donations",
    retries: 5,
    triggers: [{ cron: "*/30 * * * *" }],
  },
  async ({ step }) => {
    return runStaleMpesaDonationReconciliation({ step });
  },
);

export const eventJourneyAutomation = inngest.createFunction(
  { id: "event-journey-automation", name: "Event reminders and campaign announcements", triggers: [{ cron: "*/30 * * * *" }] },
  async ({ step }) => step.run("process-event-journey", async () => {
    const now = new Date();
    const reminderEnd = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const tickets = await prisma.ticket.findMany({
      where: { status: "ACTIVE", event: { startsAt: { gt: now, lte: reminderEnd }, reminderEnabled: true }, auditLogs: { none: { action: "EVENT_REMINDER_SENT" } } },
      include: { event: true }, take: 500,
    });
    for (const ticket of tickets) await prisma.$transaction([
      prisma.notification.create({ data: { userId: ticket.userId, type: "EVENT_REMINDER", title: `${ticket.event.title} is coming up`, body: `${ticket.event.venue || "Venue TBC"} · ${new Date(ticket.event.startsAt).toLocaleString("en-KE")}` } }),
      prisma.eventAuditLog.create({ data: { eventId: ticket.eventId, ticketId: ticket.id, actorId: ticket.userId, action: "EVENT_REMINDER_SENT" } }),
    ]);
    const savedEvents = await prisma.savedEvent.findMany({ where: { reminderSentAt: null, reminderAt: { lte: now }, event: { startsAt: { gt: now }, reminderEnabled: true } }, include: { event: true }, take: 500 });
    for (const saved of savedEvents) await prisma.$transaction([
      prisma.notification.create({ data: { userId: saved.userId, type: "SAVED_EVENT_REMINDER", title: `${saved.event.title} is coming up`, body: `${saved.event.venue || "Venue TBC"} · ${new Date(saved.event.startsAt).toLocaleString("en-KE")}` } }),
      prisma.savedEvent.update({ where: { id: saved.id }, data: { reminderSentAt: now } }),
    ]);
    const campaigns = await prisma.eventCampaign.findMany({ where: { status: "SCHEDULED", scheduledAt: { lte: now } }, include: { event: { include: { tickets: { where: { status: "ACTIVE" }, select: { userId: true } } } } }, take: 100 });
    for (const campaign of campaigns) {
      const followers = campaign.event.storeId ? await prisma.organizerFollow.findMany({ where: { storeId: campaign.event.storeId }, select: { userId: true } }) : [];
      for (const userId of [...new Set([...campaign.event.tickets.map((ticket) => ticket.userId), ...followers.map((follow) => follow.userId)])]) await prisma.notification.create({ data: { userId, type: "EVENT_ANNOUNCEMENT", title: campaign.name, body: `Update for ${campaign.event.title}` } });
      await prisma.eventCampaign.update({ where: { id: campaign.id }, data: { status: "SENT" } });
    }
    const abandoned = await prisma.order.findMany({ where: { isPaid: false, status: "ORDER_PLACED", paymentExpiresAt: { gt: now, lte: new Date(now.getTime() + 5 * 60 * 1000) } }, select: { id: true, userId: true }, take: 500 });
    for (const order of abandoned) await prisma.notification.create({ data: { userId: order.userId, type: "CHECKOUT_REMINDER", title: "Complete your event checkout", body: "Your reserved checkout is about to expire. Return to Orders to complete payment." } });
    const milestoneEvents = await prisma.event.findMany({ where: { status: "PUBLISHED", startsAt: { gt: now }, storeId: { not: null } }, include: { ticketTiers: true, store: { select: { userId: true } }, auditLogs: { where: { action: { startsWith: "SALES_MILESTONE_" } }, select: { action: true } } }, take: 200 });
    let milestones = 0;
    for (const event of milestoneEvents) { const capacity = event.ticketTiers.reduce((sum, tier) => sum + Number(tier.capacity || 0), 0); const sold = event.ticketTiers.reduce((sum, tier) => sum + tier.soldCount, 0); if (!capacity) continue; const percent = sold / capacity * 100; const reached = [100, 75, 50, 25].find((value) => percent >= value && !event.auditLogs.some((log) => log.action === `SALES_MILESTONE_${value}`)); if (!reached) continue; await prisma.$transaction([prisma.notification.create({ data: { userId: event.store.userId, type: "TICKET_SALES_MILESTONE", title: `${event.title}: ${reached}% sold`, body: `${sold} of ${capacity} available tickets have sold.` } }), prisma.eventAuditLog.create({ data: { eventId: event.id, actorId: event.store.userId, action: `SALES_MILESTONE_${reached}`, details: { sold, capacity } } })]); milestones += 1; }
    return { reminders: tickets.length, savedReminders: savedEvents.length, campaigns: campaigns.length, abandoned: abandoned.length, milestones };
  })
);
