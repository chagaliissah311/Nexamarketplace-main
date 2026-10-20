import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    product: { findMany: vi.fn() },
    stayBooking: { findFirst: vi.fn() },
    availabilityBlock: { findFirst: vi.fn() },
    $queryRaw: vi.fn(),
  },
}));

vi.mock("@/lib/prisma.js", () => ({ default: prismaMock }));

import { getAvailableUnits, getAvailableUnitsForRange, listStayProducts, quoteStay, validateStayDateRange } from "@/modules/stays";

function dateAfterToday(days) {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function datePlusDays(value, days) {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function mockQuoteUnit({
  isActive = true,
  quantity = 1,
  maxGuests = 2,
  cancellationPolicy = "FLEXIBLE",
  nightlyPrice = "100.00",
  cleaningFee = "0.00",
  minNights = 1,
  maxNights = null,
  currency = "KES",
  hostUserId,
} = {}) {
  prismaMock.$queryRaw.mockResolvedValueOnce([{
    id: "unit-1", isActive, quantity, maxGuests, cancellationPolicy,
    nightlyPrice, cleaningFee, minNights, maxNights, currency, hostUserId,
  }]);
}

describe("stay inventory and quotes", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns per-night remaining quantity after active bookings and blocks", async () => {
    prismaMock.$queryRaw.mockResolvedValue([{ available: 1 }]);
    await expect(getAvailableUnits("unit-1", "2026-11-01", "2026-11-04")).resolves.toBe(1);
    expect(prismaMock.$queryRaw).toHaveBeenCalled();
  });

  it("allows same-day turnover because checkout is exclusive", async () => {
    prismaMock.$queryRaw.mockResolvedValue([{ available: 1 }]);
    await expect(getAvailableUnits("unit-1", "2026-11-04", "2026-11-06")).resolves.toBe(1);
  });

  it("preserves date-only booking days independently of the process timezone", async () => {
    const originalTimezone = process.env.TZ;
    process.env.TZ = "Pacific/Honolulu";
    mockQuoteUnit();
    try {
      const quote = await quoteStay("unit-1", "2026-11-01", "2026-11-03", 1);
      expect(quote.checkIn.toISOString()).toBe("2026-11-01T00:00:00.000Z");
      expect(quote.checkOut.toISOString()).toBe("2026-11-03T00:00:00.000Z");
      expect(quote.nights).toBe(2);
    } finally {
      if (originalTimezone === undefined) delete process.env.TZ;
      else process.env.TZ = originalTimezone;
    }
  });

  it("rejects stays shorter than the rate plan minimum", async () => {
    mockQuoteUnit({ maxGuests: 4, minNights: 2 });
    await expect(quoteStay("unit-1", "2026-11-01", "2026-11-02", 2)).rejects.toThrow(/minimum nights/);
  });

  it("rejects guests over the accommodation limit", async () => {
    mockQuoteUnit();
    await expect(quoteStay("unit-1", "2026-11-01", "2026-11-02", 3)).rejects.toThrow(/guest count exceeds/i);
  });

  it("calculates KES totals from persisted prices as immutable snapshot values", async () => {
    mockQuoteUnit({ maxGuests: 4, nightlyPrice: "1250.50", cleaningFee: "500.00", minNights: 2, maxNights: 5 });
    await expect(quoteStay("unit-1", "2026-11-01", "2026-11-04", 2)).resolves.toMatchObject({
      nights: 3,
      nightlyPriceSnapshot: "1250.50",
      cleaningFeeSnapshot: "500.00",
      subtotal: "3751.50",
      totalPriceSnapshot: "4251.50",
      currency: "KES",
    });
  });

  it("prices multiple hotel rooms while charging the flat cleaning fee once", async () => {
    mockQuoteUnit({ quantity: 4, nightlyPrice: "1250.00", cleaningFee: "500.00" });
    await expect(quoteStay("unit-1", "2026-11-01", "2026-11-03", 4, undefined, 2)).resolves.toMatchObject({
      rooms: 2, subtotal: "5000.00", cleaningFeeSnapshot: "500.00", totalPriceSnapshot: "5500.00",
    });
  });

  it("includes host ownership only for the booking service's internal quote", async () => {
    mockQuoteUnit({ hostUserId: "host-1" });
    await expect(quoteStay("unit-1", "2026-11-01", "2026-11-02", 1, undefined, 1, { includeHostOwner: true }))
      .resolves.toMatchObject({ hostUserId: "host-1" });
    expect(prismaMock.$queryRaw).toHaveBeenCalledOnce();
  });

  it("accepts exactly 90 nights and rejects 91 before querying the unit", async () => {
    const checkIn = dateAfterToday(1);
    const checkOut = datePlusDays(checkIn, 90);
    mockQuoteUnit();

    await expect(quoteStay("unit-1", checkIn, checkOut, 1)).resolves.toMatchObject({ nights: 90 });
    prismaMock.$queryRaw.mockClear();
    await expect(quoteStay("unit-1", checkIn, datePlusDays(checkIn, 91), 1)).rejects.toThrow("cannot exceed 90 nights");
    expect(prismaMock.$queryRaw).not.toHaveBeenCalled();
  });

  it("rejects ten-year availability, quote, and search ranges before database queries", async () => {
    const checkIn = dateAfterToday(1);
    const checkOutDate = new Date(`${checkIn}T00:00:00.000Z`);
    checkOutDate.setUTCFullYear(checkOutDate.getUTCFullYear() + 10);
    const checkOut = checkOutDate.toISOString().slice(0, 10);

    await expect(getAvailableUnits("unit-1", checkIn, checkOut)).rejects.toThrow("cannot exceed 90 nights");
    await expect(getAvailableUnitsForRange(["unit-1"], checkIn, checkOut)).rejects.toThrow("cannot exceed 90 nights");
    await expect(quoteStay("unit-1", checkIn, checkOut, 1)).rejects.toThrow("cannot exceed 90 nights");
    await expect(listStayProducts({ checkIn, checkOut })).rejects.toThrow("cannot exceed 90 nights");

    expect(prismaMock.product.findMany).not.toHaveBeenCalled();
    expect(prismaMock.$queryRaw).not.toHaveBeenCalled();
  });

  it("rejects dates beyond two years in the future before querying", async () => {
    await expect(quoteStay("unit-1", "2030-01-01", "2030-01-02", 1)).rejects.toThrow("2 years in the future");
    expect(prismaMock.$queryRaw).not.toHaveBeenCalled();
  });

  it("clamps the two-year horizon correctly when the current date is a leap day", () => {
    expect(validateStayDateRange("2026-02-27", "2026-02-28", { now: new Date("2024-02-29T12:00:00Z") }).nights).toBe(1);
    expect(() => validateStayDateRange("2026-02-28", "2026-03-01", { now: new Date("2024-02-29T12:00:00Z") }))
      .toThrow("2 years in the future");
  });

  it("filters search results by persisted nightly range and all requested amenities", async () => {
    prismaMock.product.findMany.mockResolvedValue([]);
    await listStayProducts({ minPrice: 1000, maxPrice: 5000, amenities: ["Wi-Fi", "Kitchen"], take: 24, skip: 0 });
    expect(prismaMock.product.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        accommodation: expect.objectContaining({
          amenities: { hasEvery: ["Wi-Fi", "Kitchen"] },
          units: { some: expect.objectContaining({ ratePlan: { is: { nightlyPrice: { gte: 1000, lte: 5000 } } } }) },
        }),
      }),
    }));
  });

  it("keeps only room types with remaining capacity for the searched date range", async () => {
    prismaMock.product.findMany.mockResolvedValue([{
      id: "hotel-1",
      accommodation: { units: [{ id: "full-room-type" }, { id: "available-room-type" }] },
    }]);
    prismaMock.$queryRaw.mockResolvedValue([{ unitId: "available-room-type", roomsLeft: 2 }]);
    const products = await listStayProducts({ checkIn: "2026-11-01", checkOut: "2026-11-03" });
    expect(products).toHaveLength(1);
    expect(products[0].accommodation.units).toEqual([{ id: "available-room-type", roomsLeft: 2 }]);
  });
});
