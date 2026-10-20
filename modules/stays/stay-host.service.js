import prisma from "@/lib/prisma.js";
import { Prisma } from "@prisma/client";
import { getAvailableUnits } from "./stay-inventory.service.js";
import { invalidateStaySearchCache } from "./stay-search-cache.service.js";
import { MAX_STAY_NIGHTS, validateStayDateRange } from "./stay-limits.js";

const STAY_AMENITIES = new Set([
  "Wi-Fi", "Kitchen", "Washer", "Parking", "Pool", "Air conditioning",
  "Heating", "Workspace", "TV", "Breakfast", "Pets allowed", "Hot water",
]);

function text(value, label, max = 200) {
  if (typeof value !== "string") throw new Error(`${label} is required`);
  const result = value.trim();
  if (!result || result.length > max) throw new Error(`${label} is invalid`);
  return result;
}

function integer(value, label, min, max) {
  const result = Number(value);
  if (!Number.isSafeInteger(result) || result < min || result > max) throw new Error(`${label} must be a whole number from ${min} to ${max}`);
  return result;
}

function money(value, label, allowZero = true) {
  const raw = String(value ?? "");
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(raw)) throw new Error(`${label} is invalid`);
  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount < (allowZero ? 0 : 0.01) || amount > 99999999) throw new Error(`${label} is invalid`);
  return amount.toFixed(2);
}

function time(value, label) {
  if (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new Error(`${label} must use 24-hour HH:MM time`);
  return value;
}

export function validateStayListing(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Listing details are required");
  const name = text(input.name, "Title", 120);
  const description = text(input.description, "Description", 5000);
  const location = text(input.location, "Location", 180);
  const images = input.images;
  if (!Array.isArray(images) || images.length > 5 || images.some((url) => typeof url !== "string" || url.length > 2048 || !/^https:\/\//.test(url))) throw new Error("Add up to 5 valid HTTPS photos");
  const amenities = input.amenities;
  if (!Array.isArray(amenities) || amenities.length > STAY_AMENITIES.size || amenities.some((item) => !STAY_AMENITIES.has(item)) || new Set(amenities).size !== amenities.length) throw new Error("Select valid amenities");
  if (!["FLEXIBLE", "MODERATE", "STRICT"].includes(input.cancellationPolicy)) throw new Error("Select a valid cancellation policy");
  const minNights = integer(input.minNights, "Minimum nights", 1, MAX_STAY_NIGHTS);
  const maxNights = input.maxNights === "" || input.maxNights == null ? null : integer(input.maxNights, "Maximum nights", minNights, MAX_STAY_NIGHTS);
  const checkInTime = time(input.checkInTime, "Check-in time");
  const checkOutTime = time(input.checkOutTime, "Check-out time");
  const houseRules = input.houseRules == null ? "" : String(input.houseRules).trim();
  if (houseRules.length > 3000) throw new Error("House rules are too long");
  const timezone = input.timezone == null ? "Africa/Nairobi" : text(input.timezone, "Timezone", 80);
  try { new Intl.DateTimeFormat("en", { timeZone: timezone }); } catch { throw new Error("Timezone is invalid"); }
  return {
    name, description, location, images,
    maxGuests: integer(input.maxGuests, "Maximum guests", 1, 50),
    unitName: input.unitName == null ? "Entire place" : text(input.unitName, "Room type name", 100),
    quantity: input.quantity == null ? 1 : integer(input.quantity, "Room quantity", 1, 10000),
    type: input.type === "HOTEL" ? "HOTEL" : "SHORT_STAY",
    bedrooms: integer(input.bedrooms, "Bedrooms", 0, 50),
    beds: integer(input.beds, "Beds", 1, 100),
    bathrooms: integer(input.bathrooms, "Bathrooms", 1, 50),
    checkInTime, checkOutTime, cancellationPolicy: input.cancellationPolicy,
    amenities, houseRules: houseRules || null, timezone,
    nightlyPrice: money(input.nightlyPrice, "Nightly price", false),
    cleaningFee: money(input.cleaningFee, "Cleaning fee"), minNights, maxNights,
  };
}

function listingWriteData(data) {
  return {
    name: data.name, description: data.description, location: data.location,
    images: data.images, price: data.nightlyPrice, mrp: data.nightlyPrice,
    category: "KENYAN_RENTAL_HOUSES", subCategory: "Short Stay",
    type: "IN_PERSON_SESSION", isAvailable: true,
    bedrooms: data.bedrooms, bathrooms: data.bathrooms,
  };
}

export async function createHostStay(userId, input, db = prisma) {
  const data = validateStayListing(input);
  const stay = await db.$transaction(async (tx) => {
    const store = await tx.store.findUnique({ where: { userId }, select: { id: true } });
    if (!store) throw new Error("HOST_STORE_NOT_FOUND");
    const product = await tx.product.create({ data: { ...listingWriteData(data), storeId: store.id } });
    const accommodation = await tx.accommodation.create({ data: {
      productId: product.id, type: data.type, maxGuests: data.maxGuests,
      checkInTime: data.checkInTime, checkOutTime: data.checkOutTime,
      cancellationPolicy: data.cancellationPolicy, timezone: data.timezone,
      beds: data.beds, amenities: data.amenities, houseRules: data.houseRules,
    } });
    const unit = await tx.accommodationUnit.create({ data: { accommodationId: accommodation.id, name: data.unitName, quantity: data.quantity } });
    await tx.ratePlan.create({ data: { unitId: unit.id, nightlyPrice: data.nightlyPrice, cleaningFee: data.cleaningFee, minNights: data.minNights, maxNights: data.maxNights, currency: "KES" } });
    return { ...product, accommodation: { ...accommodation, units: [{ ...unit }] } };
  });
  await invalidateStaySearchCache();
  return stay;
}

export async function createHostRoomType(userId, productId, input, db = prisma) {
  const name = text(input?.name, "Room type name", 100);
  const quantity = integer(input?.quantity, "Room quantity", 1, 10000);
  const nightlyPrice = money(input?.nightlyPrice, "Nightly price", false);
  const cleaningFee = money(input?.cleaningFee ?? "0", "Cleaning fee");
  const minNights = integer(input?.minNights ?? 1, "Minimum nights", 1, MAX_STAY_NIGHTS);
  const maxNights = input?.maxNights == null || input.maxNights === "" ? null : integer(input.maxNights, "Maximum nights", minNights, MAX_STAY_NIGHTS);
  const roomType = await db.$transaction(async (tx) => {
    const owned = await tx.product.findFirst({
      where: { id: productId, category: "KENYAN_RENTAL_HOUSES", store: { userId }, accommodation: { type: "HOTEL" } },
      select: { accommodation: { select: { id: true } } },
    });
    if (!owned?.accommodation) throw new Error("STAY_NOT_FOUND");
    const unit = await tx.accommodationUnit.create({ data: { accommodationId: owned.accommodation.id, name, quantity } });
    const ratePlan = await tx.ratePlan.create({ data: { unitId: unit.id, nightlyPrice, cleaningFee, minNights, maxNights, currency: "KES" } });
    return { ...unit, ratePlan };
  });
  await invalidateStaySearchCache();
  return roomType;
}

export async function listHostStays(userId, db = prisma) {
  const store = await db.store.findUnique({ where: { userId }, select: { id: true } });
  if (!store) return [];
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const inventoryEnd = new Date(today);
  inventoryEnd.setUTCDate(inventoryEnd.getUTCDate() + 15);
  const stays = await db.product.findMany({
    where: { storeId: store.id, category: "KENYAN_RENTAL_HOUSES", accommodation: { type: { in: ["SHORT_STAY", "HOTEL"] } } },
    orderBy: { createdAt: "desc" }, take: 50,
    include: { accommodation: { include: { units: { where: { isActive: true }, take: 20, include: { ratePlan: true, blocks: { where: { checkOut: { gt: today }, checkIn: { lt: inventoryEnd } }, orderBy: { checkIn: "asc" }, take: 100 }, bookings: { where: { status: { in: ["PENDING", "CONFIRMED"] }, checkOut: { gt: today }, checkIn: { lt: inventoryEnd } }, select: { checkIn: true, checkOut: true, rooms: true }, take: 100 } } } } } },
  });
  const unitIds = stays.flatMap((stay) => stay.accommodation.units.map((unit) => unit.id));
  if (!unitIds.length) return stays;
  const perNight = await db.$queryRaw`
    SELECT u."id" AS "unitId", n.day::date AS "date",
      GREATEST(u."quantity" - COALESCE((SELECT SUM(b."rooms") FROM "StayBooking" b
        WHERE b."unitId" = u."id" AND b."status" IN ('PENDING', 'CONFIRMED')
          AND b."checkIn" <= n.day::date AND b."checkOut" > n.day::date), 0)
        - COALESCE((SELECT SUM(ab."quantity") FROM "AvailabilityBlock" ab
        WHERE ab."unitId" = u."id" AND ab."checkIn" <= n.day::date AND ab."checkOut" > n.day::date), 0), 0)::int AS "roomsLeft"
    FROM "AccommodationUnit" u
    CROSS JOIN LATERAL generate_series(${today}::date, (${today}::date + 6), interval '1 day') AS n(day)
    WHERE u."id" IN (${Prisma.join(unitIds)}) AND u."isActive" = true
    ORDER BY u."id", n.day
  `;
  const byUnit = new Map();
  for (const row of perNight) {
    const values = byUnit.get(row.unitId) || [];
    values.push({ date: row.date.toISOString().slice(0, 10), roomsLeft: Number(row.roomsLeft) });
    byUnit.set(row.unitId, values);
  }
  return stays.map((stay) => ({
    ...stay,
    accommodation: { ...stay.accommodation, units: stay.accommodation.units.map((unit) => ({ ...unit, availability: byUnit.get(unit.id) || [] })) },
  }));
}

export async function getHostStay(userId, productId, db = prisma) {
  return db.product.findFirst({
    where: { id: productId, store: { userId }, category: "KENYAN_RENTAL_HOUSES", accommodation: { type: { in: ["SHORT_STAY", "HOTEL"] } } },
    include: { accommodation: { include: { units: { where: { isActive: true }, take: 20, include: { ratePlan: true } } } } },
  });
}

export async function updateHostStay(userId, productId, input, db = prisma) {
  const data = validateStayListing(input);
  const stay = await db.$transaction(async (tx) => {
    const owned = await tx.product.findFirst({ where: { id: productId, category: "KENYAN_RENTAL_HOUSES", store: { userId }, accommodation: { type: { in: ["SHORT_STAY", "HOTEL"] } } }, select: { id: true, accommodation: { select: { id: true, units: { where: { isActive: true }, take: 20, select: { id: true } } } } } });
    if (!owned?.accommodation?.units[0]) throw new Error("STAY_NOT_FOUND");
    const unitId = owned.accommodation.units[0].id;
    await tx.$queryRaw`SELECT "id" FROM "AccommodationUnit" WHERE "id" = ${unitId} FOR UPDATE`;
    await tx.product.update({ where: { id: productId }, data: listingWriteData(data) });
    await tx.accommodation.update({ where: { id: owned.accommodation.id }, data: {
      maxGuests: data.maxGuests, checkInTime: data.checkInTime, checkOutTime: data.checkOutTime,
      cancellationPolicy: data.cancellationPolicy, timezone: data.timezone,
      beds: data.beds, amenities: data.amenities, houseRules: data.houseRules,
    } });
    await tx.accommodationUnit.update({ where: { id: unitId }, data: { name: data.unitName, quantity: data.quantity } });
    await tx.ratePlan.update({ where: { unitId }, data: { nightlyPrice: data.nightlyPrice, cleaningFee: data.cleaningFee, minNights: data.minNights, maxNights: data.maxNights } });
    return { id: productId };
  });
  await invalidateStaySearchCache();
  return stay;
}

export async function listHostStayBlocks(userId, productId, db = prisma) {
  const stays = await db.product.findMany({ where: { id: productId, store: { userId }, accommodation: { type: { in: ["SHORT_STAY", "HOTEL"] } } }, select: { accommodation: { select: { units: { where: { isActive: true }, take: 20, select: { id: true, blocks: { orderBy: { checkIn: "asc" }, take: 100 } } } } } } });
  const unit = stays[0]?.accommodation?.units[0];
  if (!unit) throw new Error("STAY_NOT_FOUND");
  return { unitId: unit.id, blocks: unit.blocks };
}

export async function mutateHostStayBlock(userId, productId, { action, checkIn: checkInValue, checkOut: checkOutValue, reason, blockId, quantity = 1, roomTypeUnitId }, db = prisma) {
  if (action !== "BLOCK" && action !== "UNBLOCK") throw new Error("INVALID_ACTION");
  const dates = action === "BLOCK" ? validateStayDateRange(checkInValue, checkOutValue) : null;
  const result = await db.$transaction(async (tx) => {
    const unitFilter = roomTypeUnitId ? Prisma.sql`AND u."id" = ${roomTypeUnitId}` : Prisma.empty;
    const ownedUnits = await tx.$queryRaw`
      SELECT u."id"
      FROM "Product" p
      JOIN "Store" s ON s."id" = p."storeId"
      JOIN "Accommodation" a ON a."productId" = p."id"
      JOIN "AccommodationUnit" u ON u."accommodationId" = a."id"
      WHERE p."id" = ${productId} AND s."userId" = ${userId}
        AND p."category" = 'KENYAN_RENTAL_HOUSES'
        AND a."type" IN ('SHORT_STAY', 'HOTEL') AND u."isActive" = true
        ${unitFilter}
      LIMIT 1
    `;
    const unitId = ownedUnits[0]?.id;
    if (!unitId) throw new Error("STAY_NOT_FOUND");
    if (action === "UNBLOCK") {
      if (typeof blockId !== "string" || !blockId) throw new Error("BLOCK_ID_REQUIRED");
      const result = await tx.availabilityBlock.deleteMany({ where: { id: blockId, unitId } });
      if (!result.count) throw new Error("BLOCK_NOT_FOUND");
      return { removed: result.count };
    }
    const { checkIn, checkOut } = dates;
    await tx.$queryRaw`SELECT "id" FROM "AccommodationUnit" WHERE "id" = ${unitId} FOR UPDATE`;
    quantity = Number(quantity);
    if (!Number.isSafeInteger(quantity) || quantity < 1) throw new Error("INVALID_QUANTITY");
    if (await getAvailableUnits(unitId, checkIn, checkOut, tx) < quantity) throw new Error("DATES_UNAVAILABLE");
    const cleanReason = reason == null ? null : String(reason).trim().slice(0, 240) || null;
    return tx.availabilityBlock.create({ data: { unitId, checkIn, checkOut, quantity, reason: cleanReason } });
  }, { maxWait: 5_000, timeout: 15_000 });
  await invalidateStaySearchCache();
  return result;
}
