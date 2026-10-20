import { algoliasearch } from "algoliasearch";
import prisma from "@/lib/prisma";
import { inngest } from "../../inngest/client.js";

const BATCH_SIZE = 50;
const RENTAL_CATEGORY = "KENYAN_RENTAL_HOUSES";

export function getRentalAvailabilityStatus({ availableUnits, totalUnits, availabilityPaused, isAvailable = true }) {
  if (availabilityPaused || !isAvailable) return "PAUSED";
  if (availableUnits === 0) return "FULLY_BOOKED";
  if (Number.isInteger(availableUnits) && Number.isInteger(totalUnits) && availableUnits < totalUnits) return "LIMITED";
  return "AVAILABLE";
}

export function getAvailabilityJobCutoffs(now = new Date()) {
  return {
    reminderCutoff: new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000),
    unconfirmedCutoff: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000),
  };
}

export async function queueRentalAvailabilityChanged({ productId, previousCount, nextCount }) {
  const events = [{
    name: "rental/availability.reindex",
    data: { productId },
  }];
  if (previousCount === 0 && Number.isInteger(nextCount) && nextCount > 0) {
    events.push({ name: "rental/availability.notify", data: { productId } });
  }
  await inngest.send(events);
}

export async function upsertAvailabilityWatch(userId, productId) {
  const product = await prisma.product.findFirst({
    where: { id: productId, category: RENTAL_CATEGORY },
    select: { id: true, availableUnits: true, availabilityPaused: true, isAvailable: true },
  });
  if (!product) return { ok: false, reason: "NOT_FOUND" };
  if (product.isAvailable && !product.availabilityPaused && product.availableUnits !== 0) {
    return { ok: false, reason: "ALREADY_AVAILABLE" };
  }
  const watch = await prisma.rentalAvailabilityWatch.upsert({
    where: { userId_productId: { userId, productId } },
    create: { userId, productId },
    update: { notifiedAt: null, createdAt: new Date() },
    select: { id: true },
  });
  return { ok: true, watch };
}

export async function indexRentalAvailability(productId) {
  const product = await prisma.product.findFirst({
    where: { id: productId, category: RENTAL_CATEGORY },
    select: {
      id: true, name: true, description: true, location: true, price: true, images: true,
      bedrooms: true, bathrooms: true, isAvailable: true, totalUnits: true, availableUnits: true,
      availabilityPaused: true, availabilityUnconfirmed: true, availabilityUpdatedAt: true,
    },
  });
  const appId = process.env.ALGOLIA_APP_ID;
  const apiKey = process.env.ALGOLIA_ADMIN_API_KEY;
  const indexName = process.env.ALGOLIA_RENTALS_INDEX;
  if (!appId || !apiKey || !indexName) throw new Error("Missing Algolia rental indexing configuration");
  const client = algoliasearch(appId, apiKey);
  if (!product) {
    await client.deleteObject({ indexName, objectID: productId });
    return { indexed: false, deleted: true };
  }
  await client.saveObjects({
    indexName,
    objects: [{
      objectID: product.id,
      name: product.name,
      description: product.description,
      location: product.location,
      price: Number(product.price),
      images: product.images,
      bedrooms: product.bedrooms,
      bathrooms: product.bathrooms,
      isAvailable: product.isAvailable,
      totalUnits: product.totalUnits,
      availableUnits: product.availableUnits,
      availabilityPaused: product.availabilityPaused,
      availabilityUnconfirmed: product.availabilityUnconfirmed,
      availabilityStatus: getRentalAvailabilityStatus(product),
      availabilityUpdatedAt: product.availabilityUpdatedAt?.toISOString() ?? null,
      category: RENTAL_CATEGORY,
    }],
  });
  return { indexed: true };
}

export async function processRentalAvailabilityReminderBatch(now = new Date()) {
  const { reminderCutoff, unconfirmedCutoff } = getAvailabilityJobCutoffs(now);
  const staleForReminder = await prisma.product.findMany({
    where: {
      category: RENTAL_CATEGORY,
      totalUnits: { not: null },
      availableUnits: { not: null },
      availabilityUpdatedAt: { lte: reminderCutoff, gt: unconfirmedCutoff },
      availabilityReminderSentAt: null,
    },
    orderBy: { availabilityUpdatedAt: "asc" },
    take: BATCH_SIZE,
    select: { id: true, name: true, availabilityUpdatedAt: true, store: { select: { userId: true } } },
  });

  const reminderEvents = staleForReminder.filter((product) => product.store?.userId).map((product) => ({
    name: "notification/send",
    id: `rental-availability-reminder-${product.id}-${product.availabilityUpdatedAt.getTime()}`,
    data: {
        userId: product.store.userId,
        type: "RENTAL_AVAILABILITY_REMINDER",
        title: "Confirm your rental availability",
        body: `Please confirm whether availability for “${product.name}” is still accurate.`,
      },
  }));
  if (reminderEvents.length) await inngest.send(reminderEvents);
  const remindedIds = staleForReminder.filter((product) => product.store?.userId).map(({ id }) => id);
  const claimedReminders = remindedIds.length
    ? await prisma.product.updateMany({
      where: {
        id: { in: remindedIds },
        availabilityUpdatedAt: { lte: reminderCutoff, gt: unconfirmedCutoff },
        availabilityReminderSentAt: null,
      },
      data: { availabilityReminderSentAt: now },
    })
    : { count: 0 };

  const staleForUnconfirmed = await prisma.product.findMany({
    where: {
      category: RENTAL_CATEGORY,
      totalUnits: { not: null },
      availableUnits: { not: null },
      availabilityUpdatedAt: { lte: unconfirmedCutoff },
      availabilityUnconfirmed: false,
    },
    orderBy: { availabilityUpdatedAt: "asc" },
    take: BATCH_SIZE,
    select: { id: true, availabilityUpdatedAt: true },
  });
  const reindexEvents = [];
  for (const product of staleForUnconfirmed) {
    const marked = await prisma.product.updateMany({
      where: { id: product.id, availabilityUpdatedAt: product.availabilityUpdatedAt, availabilityUnconfirmed: false },
      data: { availabilityUnconfirmed: true },
    });
    if (marked.count) reindexEvents.push({ name: "rental/availability.reindex", data: { productId: product.id } });
  }
  if (reindexEvents.length) await inngest.send(reindexEvents);
  return { remindersQueued: claimedReminders.count, markedUnconfirmed: reindexEvents.length, batchSize: BATCH_SIZE };
}

export async function notifyAvailabilityWatchBatch(productId) {
  const product = await prisma.product.findFirst({
    where: { id: productId, category: RENTAL_CATEGORY, isAvailable: true, availabilityPaused: false, availableUnits: { gt: 0 } },
    select: { id: true, name: true },
  });
  if (!product) return { notified: 0, hasMore: false };
  const watches = await prisma.rentalAvailabilityWatch.findMany({
    where: { productId, notifiedAt: null },
    orderBy: { createdAt: "asc" },
    take: BATCH_SIZE,
    select: { id: true, userId: true },
  });
  let notified = 0;
  for (const watch of watches) {
    const claimed = await prisma.$transaction(async (tx) => {
      const result = await tx.rentalAvailabilityWatch.updateMany({
        where: { id: watch.id, notifiedAt: null },
        data: { notifiedAt: new Date() },
      });
      if (!result.count) return false;
      await tx.notification.create({
        data: {
          userId: watch.userId,
          type: "RENTAL_AVAILABLE",
          title: "Rental availability updated",
          body: `“${product.name}” has units available again.`,
        },
      });
      return true;
    });
    if (claimed) notified += 1;
  }
  return { notified, hasMore: watches.length === BATCH_SIZE };
}

export { BATCH_SIZE as RENTAL_AVAILABILITY_BATCH_SIZE };
