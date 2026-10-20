import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { createStayHold } from "@/modules/stays/stay-booking.service.js";
import { mutateHostStayBlock } from "@/modules/stays/stay-host.service.js";

const testDatabaseUrl = process.env.STAY_CONCURRENCY_TEST_DATABASE_URL;

function normalizeHost(host) {
  return host.toLowerCase().replace(/-pooler(?=\.|$)/, "");
}

function assertSafeDatabaseConfiguration() {
  if (!testDatabaseUrl) {
    throw new Error("STAY_CONCURRENCY_TEST_DATABASE_URL is required; refusing to skip PostgreSQL integration tests.");
  }

  let testHost;
  try {
    testHost = normalizeHost(new URL(testDatabaseUrl).hostname);
  } catch {
    throw new Error("STAY_CONCURRENCY_TEST_DATABASE_URL is invalid.");
  }

  const allowlist = process.env.STAY_CONCURRENCY_TEST_ALLOWED_HOST;
  if (!allowlist || normalizeHost(allowlist) !== testHost) {
    throw new Error("The stay integration database endpoint is not in STAY_CONCURRENCY_TEST_ALLOWED_HOST.");
  }

  for (const [key, value] of Object.entries(process.env)) {
    if (key === "STAY_CONCURRENCY_TEST_DATABASE_URL"
        || !/^(?:DATABASE_URL|DIRECT_URL|SHADOW_DATABASE_URL|.*_DATABASE_URL|.*_DB_URL)$/i.test(key)
        || !value) continue;
    try {
      if (normalizeHost(new URL(value).hostname) === testHost) {
        throw new Error("The stay integration endpoint matches an application database endpoint.");
      }
    } catch (error) {
      if (error.message === "The stay integration endpoint matches an application database endpoint.") throw error;
      throw new Error("Could not safely verify a configured application database endpoint.");
    }
  }
}

assertSafeDatabaseConfiguration();

let client;
let pool;
const prismaQueryEvents = [];
const pgClientQueryCalls = [];

async function cleanupFixture(fixture) {
  if (!client || !fixture) return;
  const errors = [];
  const attempt = async (operation) => {
    try {
      await operation();
    } catch (error) {
      errors.push(error);
    }
  };

  if (fixture.unit?.id) {
    const bookings = await client.stayBooking.findMany({
      where: { unitId: fixture.unit.id },
      select: { id: true },
    }).catch((error) => {
      errors.push(error);
      return [];
    });
    const bookingIds = bookings.map(({ id }) => id);
    let attempts = [];
    if (bookingIds.length) {
      attempts = await client.stayPaymentAttempt.findMany({
        where: { bookingId: { in: bookingIds } },
        select: { id: true },
      }).catch((error) => {
        errors.push(error);
        return [];
      });
    }
    const attemptIds = attempts.map(({ id }) => id);
    if (attemptIds.length) {
      await attempt(() => client.unmatchedPayment.deleteMany({ where: { attemptId: { in: attemptIds } } }));
    }
    if (bookingIds.length) {
      await attempt(() => client.refundRecord.deleteMany({ where: { bookingId: { in: bookingIds } } }));
      await attempt(() => client.stayPaymentAttempt.deleteMany({ where: { bookingId: { in: bookingIds } } }));
    }
    await attempt(() => client.availabilityBlock.deleteMany({ where: { unitId: fixture.unit.id } }));
    await attempt(() => client.stayBooking.deleteMany({ where: { unitId: fixture.unit.id } }));
    await attempt(() => client.ratePlan.deleteMany({ where: { unitId: fixture.unit.id } }));
    await attempt(() => client.accommodationUnit.delete({ where: { id: fixture.unit.id } }));
  }
  if (fixture.accommodation?.id) {
    await attempt(() => client.accommodation.delete({ where: { id: fixture.accommodation.id } }));
  }
  if (fixture.product?.id) await attempt(() => client.product.delete({ where: { id: fixture.product.id } }));
  if (fixture.store?.id) await attempt(() => client.store.delete({ where: { id: fixture.store.id } }));
  for (const user of [fixture.guestB, fixture.guestA, fixture.host]) {
    if (user?.id) await attempt(() => client.user.delete({ where: { id: user.id } }));
  }
  if (errors.length) throw new AggregateError(errors, "Failed to clean up this stay integration fixture.");
}

async function createFixture({ quantity = 1 } = {}) {
  const tag = `stay-it-${randomUUID()}`;
  const fixture = {};
  try {
    fixture.host = await client.user.create({
      data: { name: `${tag} host`, email: `${tag}-host@example.test` },
    });
    fixture.guestA = await client.user.create({
      data: { name: `${tag} guest-a`, email: `${tag}-guest-a@example.test` },
    });
    fixture.guestB = await client.user.create({
      data: { name: `${tag} guest-b`, email: `${tag}-guest-b@example.test` },
    });
    fixture.store = await client.store.create({
      data: {
        userId: fixture.host.id,
        name: `${tag} store`,
        username: tag,
        description: "Isolated stay integration fixture",
        logo: "https://example.test/logo.png",
        email: fixture.host.email,
        contact: "254700000000",
        address: "Test address",
        isActive: true,
        status: "active",
      },
    });
    fixture.product = await client.product.create({
      data: {
        name: `${tag} room type`,
        description: "Isolated stay integration fixture",
        mrp: 100,
        price: 100,
        images: [],
        category: "KENYAN_RENTAL_HOUSES",
        subCategory: "Integration Test",
        storeId: fixture.store.id,
      },
    });
    fixture.accommodation = await client.accommodation.create({
      data: { productId: fixture.product.id, type: "HOTEL", maxGuests: 2 },
    });
    fixture.unit = await client.accommodationUnit.create({
      data: { accommodationId: fixture.accommodation.id, name: `${tag} room`, quantity },
    });
    await client.ratePlan.create({
      data: { unitId: fixture.unit.id, nightlyPrice: 100, minNights: 1 },
    });
    return fixture;
  } catch (error) {
    await cleanupFixture(fixture);
    throw error;
  }
}

async function withFixture(run, options) {
  const fixture = await createFixture(options);
  try {
    return await run(fixture);
  } finally {
    await cleanupFixture(fixture);
  }
}

function createDirectBooking(fixture, {
  guestId = fixture.guestA.id,
  checkIn,
  checkOut,
  nights,
  rooms = 1,
}) {
  return client.stayBooking.create({
    data: {
      guestId,
      unitId: fixture.unit.id,
      checkIn: new Date(`${checkIn}T00:00:00Z`),
      checkOut: new Date(`${checkOut}T00:00:00Z`),
      guests: 1,
      rooms,
      nights,
      nightlyPriceSnapshot: 100,
      cleaningFeeSnapshot: 0,
      totalPriceSnapshot: 100 * nights * rooms,
      holdExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
    },
  });
}

function dateOffset(days) {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function dateRange(startOffset, nights) {
  return { checkIn: dateOffset(startOffset), checkOut: dateOffset(startOffset + nights) };
}

function integrationTest(name, run) {
  return it(name, run, 60_000);
}

describe("real PostgreSQL stay hold concurrency", () => {
  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: testDatabaseUrl, max: 3 });
    pool.on("connect", (connection) => {
      const originalQuery = connection.query.bind(connection);
      connection.query = (...args) => {
        pgClientQueryCalls.push(args[0]);
        return originalQuery(...args);
      };
    });
    client = new PrismaClient({
      adapter: new PrismaPg(pool),
      log: [{ emit: "event", level: "query" }],
    });
    client.$on("query", ({ query }) => prismaQueryEvents.push(query));
    await client.$queryRaw`SELECT 1`;
  }, 30_000);

  afterAll(async () => {
    try {
      await client?.$disconnect();
    } finally {
      await pool?.end();
    }
  }, 30_000);

  integrationTest("allows only one of two simultaneous guests to book the last room", async () => {
    await withFixture(async ({ unit, guestA, guestB }) => {
      const dates = dateRange(14, 3);
      const results = await Promise.allSettled([guestA, guestB].map((guest) => createStayHold({
        guestId: guest.id,
        unitId: unit.id,
        ...dates,
        guests: 1,
        db: client,
      })));
      expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
      expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
      expect(await client.stayBooking.aggregate({
        where: { unitId: unit.id },
        _sum: { rooms: true },
      })).toMatchObject({ _sum: { rooms: 1 } });
    });
  });

  integrationTest("serializes a host block against a guest hold for the last room", async () => {
    await withFixture(async ({ host, product, unit, guestA }) => {
      const dates = dateRange(20, 2);
      const booking = createStayHold({
        guestId: guestA.id,
        unitId: unit.id,
        ...dates,
        guests: 1,
        db: client,
      });
      const block = mutateHostStayBlock(host.id, product.id, {
        action: "BLOCK",
        ...dates,
        quantity: 1,
        roomTypeUnitId: unit.id,
      }, client);
      const results = await Promise.allSettled([booking, block]);
      expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
      expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
      expect(await client.stayBooking.count({ where: { unitId: unit.id } })
        + await client.availabilityBlock.count({ where: { unitId: unit.id } })).toBe(1);
    });
  });

  integrationTest("keeps hold and block transaction statement counts bounded", async () => {
    await withFixture(async ({ host, product, unit, guestA }) => {
      const countStatements = (start) => {
        const queries = prismaQueryEvents.slice(start);
        return {
          dataStatements: queries.filter((query) => !/^\s*(BEGIN|COMMIT|ROLLBACK)\b/i.test(query)).length,
          totalStatements: queries.length,
        };
      };
      let start = prismaQueryEvents.length;
      let roundTripStart = pgClientQueryCalls.length;
      await createStayHold({
        guestId: guestA.id,
        unitId: unit.id,
        ...dateRange(24, 2),
        guests: 1,
        db: client,
      });
      const holdStatements = countStatements(start);
      const holdRoundTrips = pgClientQueryCalls.length - roundTripStart;

      start = prismaQueryEvents.length;
      roundTripStart = pgClientQueryCalls.length;
      await mutateHostStayBlock(host.id, product.id, {
        action: "BLOCK",
        ...dateRange(34, 2),
        quantity: 1,
        roomTypeUnitId: unit.id,
      }, client);
      const blockStatements = countStatements(start);
      const blockRoundTrips = pgClientQueryCalls.length - roundTripStart;

      expect({ holdStatements, blockStatements, holdRoundTrips, blockRoundTrips }).toEqual({
        holdStatements: { dataStatements: 4, totalStatements: 5 },
        blockStatements: { dataStatements: 4, totalStatements: 5 },
        holdRoundTrips: 6,
        blockRoundTrips: 6,
      });
    });
  });

  integrationTest("enforces database guards in both directions between blocks and active bookings", async () => {
    await withFixture(async ({ unit, guestA, guestB }) => {
      const blockDates = dateRange(30, 2);
      const bookingDates = dateRange(40, 2);
      await client.availabilityBlock.create({
        data: {
          unitId: unit.id,
          checkIn: new Date(`${blockDates.checkIn}T00:00:00Z`),
          checkOut: new Date(`${blockDates.checkOut}T00:00:00Z`),
        },
      });
      await expect(createDirectBooking({ unit, guestA }, {
        checkIn: blockDates.checkIn, checkOut: dateOffset(31), nights: 1,
      }))
        .rejects.toBeTruthy();

      await createStayHold({
        guestId: guestB.id,
        unitId: unit.id,
        ...bookingDates,
        guests: 1,
        db: client,
      });
      await expect(client.availabilityBlock.create({
        data: {
          unitId: unit.id,
          checkIn: new Date(`${dateOffset(41)}T00:00:00Z`),
          checkOut: new Date(`${dateOffset(42)}T00:00:00Z`),
        },
      })).rejects.toBeTruthy();
    });
  });

  integrationTest("supports a multi-room booking and rejects a request above remaining quantity", async () => {
    await withFixture(async ({ unit, guestA, guestB }) => {
      await client.accommodationUnit.update({ where: { id: unit.id }, data: { quantity: 3 } });
      const first = await createStayHold({
        guestId: guestA.id, unitId: unit.id, ...dateRange(50, 2),
        guests: 4, rooms: 2, db: client,
      });
      expect(first.rooms).toBe(2);
      await expect(createStayHold({
        guestId: guestB.id, unitId: unit.id, ...dateRange(50, 2),
        guests: 2, rooms: 2, db: client,
      })).rejects.toThrow("DATES_UNAVAILABLE");
    }, { quantity: 3 });
  });

  integrationTest("counts blocked rooms against room-type quantity", async () => {
    await withFixture(async ({ unit, guestA, guestB }) => {
      const dates = dateRange(60, 2);
      await client.accommodationUnit.update({ where: { id: unit.id }, data: { quantity: 3 } });
      await client.availabilityBlock.create({
        data: {
          unitId: unit.id,
          checkIn: new Date(`${dates.checkIn}T00:00:00Z`),
          checkOut: new Date(`${dates.checkOut}T00:00:00Z`),
          quantity: 2,
        },
      });
      const hold = await createStayHold({
        guestId: guestA.id, unitId: unit.id, ...dates,
        guests: 1, rooms: 1, db: client,
      });
      expect(hold.rooms).toBe(1);
      await expect(createStayHold({
        guestId: guestB.id, unitId: unit.id, ...dates,
        guests: 2, rooms: 2, db: client,
      })).rejects.toThrow("DATES_UNAVAILABLE");
    }, { quantity: 3 });
  });

  integrationTest("refuses to reduce room quantity below existing active bookings", async () => {
    await withFixture(async ({ unit, guestA }) => {
      await createStayHold({
        guestId: guestA.id, unitId: unit.id, ...dateRange(70, 2),
        guests: 2, rooms: 2, db: client,
      });
      await expect(client.accommodationUnit.update({
        where: { id: unit.id },
        data: { quantity: 1 },
      })).rejects.toBeTruthy();
      await expect(client.accommodationUnit.findUnique({ where: { id: unit.id } }))
        .resolves.toMatchObject({ quantity: 3 });
    }, { quantity: 3 });
  });

  integrationTest("accepts exactly 90 nights at the database layer", async () => {
    await withFixture(async (fixture) => {
      const dates90 = dateRange(2, 90);
      const accepted = await createDirectBooking(fixture, {
        ...dates90, nights: 90,
      });
      expect(accepted.nights).toBe(90);
    });
  });

  integrationTest("rejects a 91-night booking at the database layer", async () => {
    await withFixture(async (fixture) => {
      const dates91 = dateRange(120, 91);
      await expect(createDirectBooking(fixture, { ...dates91, nights: 91 })).rejects.toBeTruthy();
    });
  });

  integrationTest("rejects a 91-night availability block at the database layer", async () => {
    await withFixture(async (fixture) => {
      const dates91 = dateRange(120, 91);
      await expect(client.availabilityBlock.create({
        data: {
          unitId: fixture.unit.id,
          checkIn: new Date(`${dates91.checkIn}T00:00:00Z`),
          checkOut: new Date(`${dates91.checkOut}T00:00:00Z`),
        },
      })).rejects.toBeTruthy();
    });
  });

  function tenYearRange() {
    const checkIn = dateOffset(2);
    const checkOutDate = new Date(`${checkIn}T00:00:00Z`);
    checkOutDate.setUTCFullYear(checkOutDate.getUTCFullYear() + 10);
    const checkOut = checkOutDate.toISOString().slice(0, 10);
    return {
      checkIn,
      checkOut,
      nights: (checkOutDate.getTime() - new Date(`${checkIn}T00:00:00Z`).getTime()) / (24 * 60 * 60 * 1000),
    };
  }

  integrationTest("rejects ten-year availability blocks before capacity loops", async () => {
    await withFixture(async (fixture) => {
      const { checkIn, checkOut } = tenYearRange();
      await expect(client.availabilityBlock.create({
        data: {
          unitId: fixture.unit.id,
          checkIn: new Date(`${checkIn}T00:00:00Z`),
          checkOut: new Date(`${checkOut}T00:00:00Z`),
        },
      })).rejects.toBeTruthy();
    });
  });

  integrationTest("rejects ten-year bookings before capacity loops", async () => {
    await withFixture(async (fixture) => {
      await expect(createDirectBooking(fixture, tenYearRange())).rejects.toBeTruthy();
    });
  });

  integrationTest("caps rate-plan stay lengths at 90 nights in the database", async () => {
    await withFixture(async (fixture) => {
      await expect(client.ratePlan.update({
        where: { unitId: fixture.unit.id },
        data: { maxNights: 91 },
      })).rejects.toBeTruthy();
    });
  });

  integrationTest("rejects blocks beyond the two-year database horizon", async () => {
    await withFixture(async (fixture) => {
      const beyondHorizon = new Date();
      beyondHorizon.setUTCDate(beyondHorizon.getUTCDate() + 740);
      const nextDay = new Date(beyondHorizon);
      nextDay.setUTCDate(nextDay.getUTCDate() + 1);
      const checkIn = beyondHorizon.toISOString().slice(0, 10);
      const checkOut = nextDay.toISOString().slice(0, 10);
      await expect(client.availabilityBlock.create({
        data: {
          unitId: fixture.unit.id,
          checkIn: new Date(`${checkIn}T00:00:00Z`),
          checkOut: new Date(`${checkOut}T00:00:00Z`),
        },
      })).rejects.toBeTruthy();
    });
  });

  integrationTest("rejects bookings beyond the two-year database horizon", async () => {
    await withFixture(async (fixture) => {
      const beyondHorizon = new Date();
      beyondHorizon.setUTCDate(beyondHorizon.getUTCDate() + 740);
      const nextDay = new Date(beyondHorizon);
      nextDay.setUTCDate(nextDay.getUTCDate() + 1);
      const checkIn = beyondHorizon.toISOString().slice(0, 10);
      const checkOut = nextDay.toISOString().slice(0, 10);
      await expect(createDirectBooking(fixture, { checkIn, checkOut, nights: 1 })).rejects.toBeTruthy();
    });
  });
});
