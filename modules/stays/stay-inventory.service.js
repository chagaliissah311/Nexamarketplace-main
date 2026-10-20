import prisma from "@/lib/prisma.js";
import { Prisma } from "@prisma/client";
import { validateStayDateRange } from "./stay-limits.js";

function decimalToCents(value, name) {
  const text = String(value);
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) throw new Error(`${name} must be a decimal amount with at most two places`);
  const cents = Number(match[2]) * 100 + Number((match[3] || "").padEnd(2, "0"));
  if (!Number.isSafeInteger(cents) || (match[1] && cents !== 0)) throw new Error(`${name} is invalid`);
  return cents;
}

const money = (cents) => `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;

export async function getAvailableUnits(unitId, checkInValue, checkOutValue, db = prisma) {
  if (typeof unitId !== "string" || !unitId) throw new Error("unitId is required");
  const { checkIn, checkOut } = validateStayDateRange(checkInValue, checkOutValue);
  if (!db.$queryRaw) throw new Error("Database availability query is unavailable");
  const rows = await db.$queryRaw`
    SELECT MIN(GREATEST(u."quantity" - COALESCE((
      SELECT SUM(b."rooms") FROM "StayBooking" b
      WHERE b."unitId" = u."id" AND b."status" IN ('PENDING', 'CONFIRMED')
        AND b."checkIn" <= n.day AND b."checkOut" > n.day
    ), 0) - COALESCE((
      SELECT SUM(ab."quantity") FROM "AvailabilityBlock" ab
      WHERE ab."unitId" = u."id" AND ab."checkIn" <= n.day AND ab."checkOut" > n.day
    ), 0), 0))::int AS "available"
    FROM "AccommodationUnit" u
    CROSS JOIN LATERAL generate_series(${checkIn}::date, (${checkOut}::date - 1), interval '1 day') AS n(day)
    WHERE u."id" = ${unitId} AND u."isActive" = true
    GROUP BY u."quantity"
  `;
  return Number(rows[0]?.available ?? 0);
}

export async function getAvailableUnitsForRange(unitIds, checkInValue, checkOutValue, db = prisma) {
  const { checkIn, checkOut } = validateStayDateRange(checkInValue, checkOutValue);
  const ids = [...new Set(unitIds)].filter((id) => typeof id === "string" && id);
  if (!ids.length) return new Map();
  if (!db.$queryRaw) throw new Error("Database availability query is unavailable");
  const rows = await db.$queryRaw`
    SELECT u."id" AS "unitId",
      MIN(GREATEST(u."quantity" - COALESCE((
        SELECT SUM(b."rooms") FROM "StayBooking" b
        WHERE b."unitId" = u."id" AND b."status" IN ('PENDING', 'CONFIRMED')
          AND b."checkIn" <= n.day AND b."checkOut" > n.day
      ), 0) - COALESCE((
        SELECT SUM(ab."quantity") FROM "AvailabilityBlock" ab
        WHERE ab."unitId" = u."id" AND ab."checkIn" <= n.day AND ab."checkOut" > n.day
      ), 0), 0))::int AS "roomsLeft"
    FROM "AccommodationUnit" u
    CROSS JOIN LATERAL generate_series(${checkIn}::date, (${checkOut}::date - 1), interval '1 day') AS n(day)
    WHERE u."id" IN (${Prisma.join(ids)}) AND u."isActive" = true
    GROUP BY u."id", u."quantity"
  `;
  return new Map(rows.map((row) => [row.unitId, Number(row.roomsLeft)]));
}

export async function quoteStay(unitId, checkInValue, checkOutValue, guests, db = prisma, rooms = 1, { includeHostOwner = false } = {}) {
  if (typeof unitId !== "string" || !unitId) throw new Error("unitId is required");
  if (!Number.isInteger(guests) || guests < 1) throw new Error("guests must be a positive integer");
  if (!Number.isInteger(rooms) || rooms < 1 || rooms > 100) throw new Error("rooms must be a positive integer");
  const dates = validateStayDateRange(checkInValue, checkOutValue);
  const hostSelect = includeHostOwner ? Prisma.sql`, s."userId" AS "hostUserId"` : Prisma.empty;
  const hostJoins = includeHostOwner ? Prisma.sql`
    LEFT JOIN "Product" p ON p."id" = a."productId"
    LEFT JOIN "Store" s ON s."id" = p."storeId"
  ` : Prisma.empty;
  const [unit] = await db.$queryRaw`
    SELECT u."id", u."isActive", u."quantity", a."maxGuests", a."cancellationPolicy",
      r."nightlyPrice", r."cleaningFee", r."minNights", r."maxNights", r."currency"
      ${hostSelect}
    FROM "AccommodationUnit" u
    JOIN "Accommodation" a ON a."id" = u."accommodationId"
    JOIN "RatePlan" r ON r."unitId" = u."id"
    ${hostJoins}
    WHERE u."id" = ${unitId}
    LIMIT 1
  `;
  if (!unit || !unit.isActive) throw new Error("Stay unit is unavailable for quoting");
  if (rooms > unit.quantity) throw new Error("Requested rooms exceed the room type quantity");
  if (guests > unit.maxGuests * rooms) throw new Error("Guest count exceeds the accommodation limit");

  const rate = unit;
  if (dates.nights < rate.minNights) throw new Error("Stay is shorter than the minimum nights");
  if (rate.maxNights !== null && dates.nights > rate.maxNights) throw new Error("Stay exceeds the maximum nights");
  if (rate.currency !== "KES") throw new Error("Only KES rate plans are supported");

  const nightlyPriceCents = decimalToCents(rate.nightlyPrice, "nightlyPrice");
  const cleaningFeeCents = decimalToCents(rate.cleaningFee, "cleaningFee");
  const subtotalCents = nightlyPriceCents * dates.nights * rooms;
  const totalCents = subtotalCents + cleaningFeeCents;
  if (!Number.isSafeInteger(totalCents)) throw new Error("Quoted total exceeds the supported amount");

  const quote = {
    unitId,
    checkIn: dates.checkIn,
    checkOut: dates.checkOut,
    guests,
    rooms,
    nights: dates.nights,
    nightlyPriceSnapshot: money(nightlyPriceCents),
    cleaningFeeSnapshot: money(cleaningFeeCents),
    cancellationPolicySnapshot: unit.cancellationPolicy,
    subtotal: money(subtotalCents),
    totalPriceSnapshot: money(totalCents),
    currency: rate.currency,
  };
  if (includeHostOwner) quote.hostUserId = unit.hostUserId ?? null;
  return quote;
}
