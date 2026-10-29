// Rental management service. Consumers import through modules/rentals/index.js.
import prisma from "@/lib/prisma";
import redis from "@/lib/redisClient";
import { queueRentalAvailabilityChanged } from "./rental-events.service.js";
import logger from "@/lib/logger";

const PUBLIC_RENTALS_CACHE_VERSION_KEY = "cache:rentals:version";
const log = logger.child({ module: "rental-management" });

async function invalidatePublicRentalCache(productId) {
  try {
    await redis.incr(PUBLIC_RENTALS_CACHE_VERSION_KEY);
  } catch {}
  if (productId) {
    try {
      const { invalidateProductDetails } = await import("@/lib/cache");
      await invalidateProductDetails(productId);
    } catch {}
  }
}

export async function findVendorStore(userId) {
  return prisma.store.findUnique({ where: { userId }, select: { id: true } });
}

export async function createRental(storeId, { name, description, price, location, bedrooms, bathrooms, viewingFee, images, isAvailable = true, totalUnits = 1 }) {
  const store = await prisma.store.findUnique({ where: { id: storeId }, select: { id: true } });
  if (!store) throw new Error("Active store manager profile not found.");
  if (!Number.isSafeInteger(totalUnits) || totalUnits < 1 || totalUnits > 10000) {
    throw new Error("Total units must be a whole number between 1 and 10000.");
  }

  const rental = await prisma.product.create({
    data: {
      name,
      description,
      price,
      mrp: price,
      category: "KENYAN_RENTAL_HOUSES",
      subCategory: "Rental Listing",
      type: "IN_PERSON_SESSION",
      isAvailable: Boolean(isAvailable),
      images,
      storeId: store.id,
      location: location || "Eldoret",
      bedrooms,
      bathrooms,
      viewingFee: viewingFee ?? 200.0,
      totalUnits,
      availableUnits: totalUnits,
      availabilityUpdatedAt: new Date(),
    },
  });
  await invalidatePublicRentalCache(rental.id);
  await publishAvailabilityChange(rental.id, { previousCount: null, nextCount: totalUnits, changed: true });
  return rental;
}

const inventorySelect = {
  id: true,
  totalUnits: true,
  availableUnits: true,
  availabilityUpdatedAt: true,
  availabilityPaused: true,
  availabilityUnconfirmed: true,
};

async function publishAvailabilityChange(productId, { previousCount, nextCount, changed }) {
  if (!changed) return;
  try {
    await queueRentalAvailabilityChanged({ productId, previousCount, nextCount });
  } catch (error) {
    log.error({ productId, err: error }, "Failed to queue rental availability events");
  }
}

function validCount(value) {
  return Number.isSafeInteger(value) && value >= 0 && value <= 10000;
}

/**
 * All long-term inventory edits go through this function. Counter changes use
 * compare-and-swap updateMany predicates so concurrent requests cannot produce
 * negative counts or exceed the landlord-declared total.
 */
export async function updateAvailability({ rentalId, storeId, action, totalUnits, availableUnits, value }) {
  if (!rentalId || !storeId) return { ok: false, reason: "NOT_FOUND" };

  if (action === "CONFIGURE") {
    if (!Number.isSafeInteger(totalUnits) || totalUnits < 1 || totalUnits > 10000 ||
        !validCount(availableUnits) || availableUnits > totalUnits) {
      return { ok: false, reason: "INVALID_COUNT" };
    }

    const result = await prisma.product.updateMany({
      where: {
        id: rentalId,
        storeId,
        category: "KENYAN_RENTAL_HOUSES",
        totalUnits: null,
        availableUnits: null,
      },
      data: { totalUnits, availableUnits, availabilityUpdatedAt: new Date(), availabilityReminderSentAt: null, availabilityUnconfirmed: false },
    });
    if (result.count === 0) {
      const existing = await prisma.product.findFirst({
        where: { id: rentalId, storeId, category: "KENYAN_RENTAL_HOUSES" },
        select: { id: true },
      });
      return { ok: false, reason: existing ? "CONFLICT" : "NOT_FOUND" };
    }
    await invalidatePublicRentalCache(rentalId);
    await publishAvailabilityChange(rentalId, { previousCount: null, nextCount: availableUnits, changed: true });
    return { ok: true, rental: await prisma.product.findFirst({ where: { id: rentalId, storeId }, select: inventorySelect }) };
  }

  if (action === "PAUSE") {
    if (typeof value !== "boolean") return { ok: false, reason: "INVALID_VALUE" };
    const result = await prisma.product.updateMany({
      where: { id: rentalId, storeId, category: "KENYAN_RENTAL_HOUSES", availabilityPaused: { not: value } },
      data: { availabilityPaused: value },
    });
    if (result.count === 0) {
      const existing = await prisma.product.findFirst({ where: { id: rentalId, storeId, category: "KENYAN_RENTAL_HOUSES" }, select: { id: true } });
      if (!existing) return { ok: false, reason: "NOT_FOUND" };
    } else {
      await invalidatePublicRentalCache(rentalId);
      const current = await prisma.product.findFirst({
        where: { id: rentalId, storeId },
        select: { availableUnits: true, availabilityUnconfirmed: true },
      });
      await publishAvailabilityChange(rentalId, {
        previousCount: value ? undefined : 0,
        nextCount: value ? undefined : current?.availableUnits,
        changed: true,
      });
    }
    return { ok: true, rental: await prisma.product.findFirst({ where: { id: rentalId, storeId }, select: inventorySelect }) };
  }

  if (action === "SET_AVAILABLE") {
    if (!validCount(value)) return { ok: false, reason: "INVALID_COUNT" };
    const current = await prisma.product.findFirst({
      where: { id: rentalId, storeId, category: "KENYAN_RENTAL_HOUSES" },
      select: inventorySelect,
    });
    if (!current) return { ok: false, reason: "NOT_FOUND" };
    if (current.totalUnits === null || current.availableUnits === null) return { ok: false, reason: "NOT_CONFIGURED" };
    if (value > current.totalUnits) return { ok: false, reason: "INVALID_COUNT" };

    const result = await prisma.product.updateMany({
      where: {
        id: rentalId,
        storeId,
        category: "KENYAN_RENTAL_HOUSES",
        totalUnits: current.totalUnits,
        availableUnits: current.availableUnits,
      },
      data: { availableUnits: value, availabilityUpdatedAt: new Date(), availabilityReminderSentAt: null, availabilityUnconfirmed: false },
    });
    if (result.count === 0) return { ok: false, reason: "CONFLICT" };
    await invalidatePublicRentalCache(rentalId);
    await publishAvailabilityChange(rentalId, { previousCount: current.availableUnits, nextCount: value, changed: value !== current.availableUnits || current.availabilityUnconfirmed });
    return { ok: true, rental: await prisma.product.findFirst({ where: { id: rentalId, storeId }, select: inventorySelect }) };
  }

  if (action === "INCREMENT" || action === "DECREMENT") {
    const current = await prisma.product.findFirst({
      where: { id: rentalId, storeId, category: "KENYAN_RENTAL_HOUSES" },
      select: inventorySelect,
    });
    if (!current) return { ok: false, reason: "NOT_FOUND" };
    if (current.totalUnits === null || current.availableUnits === null) return { ok: false, reason: "NOT_CONFIGURED" };
    if (action === "INCREMENT" && current.availableUnits >= current.totalUnits) return { ok: false, reason: "AT_MAXIMUM" };
    if (action === "DECREMENT" && current.availableUnits <= 0) return { ok: false, reason: "AT_MINIMUM" };

    const delta = action === "INCREMENT" ? 1 : -1;
    const result = await prisma.product.updateMany({
      where: {
        id: rentalId,
        storeId,
        category: "KENYAN_RENTAL_HOUSES",
        totalUnits: current.totalUnits,
        availableUnits: current.availableUnits,
      },
      data: { availableUnits: { increment: delta }, availabilityUpdatedAt: new Date(), availabilityReminderSentAt: null, availabilityUnconfirmed: false },
    });
    if (result.count === 0) return { ok: false, reason: "CONFLICT" };
    await invalidatePublicRentalCache(rentalId);
    await publishAvailabilityChange(rentalId, { previousCount: current.availableUnits, nextCount: current.availableUnits + delta, changed: true });
    return { ok: true, rental: await prisma.product.findFirst({ where: { id: rentalId, storeId }, select: inventorySelect }) };
  }

  if (action === "CONFIRM_CURRENT") {
    const current = await prisma.product.findFirst({
      where: { id: rentalId, storeId, category: "KENYAN_RENTAL_HOUSES" },
      select: inventorySelect,
    });
    if (!current) return { ok: false, reason: "NOT_FOUND" };
    if (current.totalUnits === null || current.availableUnits === null) return { ok: false, reason: "NOT_CONFIGURED" };
    const result = await prisma.product.updateMany({
      where: {
        id: rentalId,
        storeId,
        category: "KENYAN_RENTAL_HOUSES",
        totalUnits: current.totalUnits,
        availableUnits: current.availableUnits,
        availabilityUpdatedAt: current.availabilityUpdatedAt,
      },
      data: { availabilityUpdatedAt: new Date(), availabilityReminderSentAt: null, availabilityUnconfirmed: false },
    });
    if (result.count === 0) return { ok: false, reason: "CONFLICT" };
    await invalidatePublicRentalCache(rentalId);
    await publishAvailabilityChange(rentalId, { changed: current.availabilityUnconfirmed });
    return { ok: true, rental: await prisma.product.findFirst({ where: { id: rentalId, storeId }, select: inventorySelect }) };
  }

  return { ok: false, reason: "INVALID_ACTION" };
}

export async function updateRentalAvailability(rentalId, storeId, isAvailable) {
  const nextAvailable = Boolean(isAvailable);
  const result = await prisma.product.updateMany({
    where: { id: rentalId, storeId, isAvailable: { not: nextAvailable } },
    data: { isAvailable: nextAvailable },
  });
  const ok = result.count > 0;
  if (ok) {
    await invalidatePublicRentalCache(rentalId);
    try {
      const { invalidateCacheTag } = await import('@/lib/cache');
      await invalidateCacheTag('cache:products:keys');
      await invalidateCacheTag(`cache:store-products:${storeId}:keys`);
    } catch (e) {}
    const current = await prisma.product.findFirst({ where: { id: rentalId, storeId }, select: { availableUnits: true } });
    await publishAvailabilityChange(rentalId, {
      previousCount: nextAvailable ? 0 : undefined,
      nextCount: nextAvailable ? current?.availableUnits : undefined,
      changed: true,
    });
  }
  return ok;
}

export async function findRentalsForStore(storeId, { page = 1, limit = 25 } = {}) {
  const currentPage = Math.max(Number(page) || 1, 1);
  const resolvedLimit = Math.min(Math.max(Number(limit) || 25, 1), 100);
  const rows = await prisma.product.findMany({
    where: { storeId, category: "KENYAN_RENTAL_HOUSES", accommodation: null },
    orderBy: { createdAt: "desc" },
    skip: (currentPage - 1) * resolvedLimit,
    take: resolvedLimit + 1,
    select: {
      id: true,
      name: true,
      description: true,
      price: true,
      images: true,
      category: true,
      isAvailable: true,
      location: true,
      bedrooms: true,
      bathrooms: true,
      viewingFee: true,
      createdAt: true,
      totalUnits: true,
      availableUnits: true,
      availabilityUpdatedAt: true,
      availabilityPaused: true,
    },
  });
  const hasMore = rows.length > resolvedLimit;
  return {
    rentals: hasMore ? rows.slice(0, resolvedLimit) : rows,
    pagination: { page: currentPage, limit: resolvedLimit, hasMore },
  };
}
