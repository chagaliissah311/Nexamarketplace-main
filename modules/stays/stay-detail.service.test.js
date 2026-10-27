import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    product: { findFirst: vi.fn() },
    stayBooking: { findMany: vi.fn() },
    availabilityBlock: { findMany: vi.fn() },
  },
}));

vi.mock("@/lib/prisma.js", () => ({ default: prismaMock }));

import { getStayDetailAvailability } from "./stay-detail.service.js";

describe("stay detail availability service", () => {
  beforeEach(() => vi.clearAllMocks());

  it("preserves the product, booking, and availability-block queries", async () => {
    const product = {
      id: "stay-1",
      accommodation: { units: [{ id: "unit-1" }, { id: "unit-2" }] },
    };
    const bookings = [{ unitId: "unit-1", rooms: 1 }];
    const blocks = [{ unitId: "unit-2", quantity: 1 }];
    prismaMock.product.findFirst.mockResolvedValue(product);
    prismaMock.stayBooking.findMany.mockResolvedValue(bookings);
    prismaMock.availabilityBlock.findMany.mockResolvedValue(blocks);

    const stay = await getStayDetailAvailability("stay-1");
    expect(stay).toEqual({
      product,
      units: product.accommodation.units,
      bookings,
      blocks,
      calendarStart: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });

    expect(prismaMock.product.findFirst).toHaveBeenCalledWith({
      where: { id: "stay-1", isAvailable: true, accommodation: { type: { in: ["SHORT_STAY", "HOTEL"] } } },
      include: {
        accommodation: {
          include: {
            units: {
              where: { isActive: true, ratePlan: { isNot: null } },
              include: { ratePlan: true },
              take: 20,
            },
          },
        },
      },
    });
    const bookingQuery = prismaMock.stayBooking.findMany.mock.calls[0][0];
    const blockQuery = prismaMock.availabilityBlock.findMany.mock.calls[0][0];
    const start = bookingQuery.where.checkOut.gt;
    const end = bookingQuery.where.checkIn.lt;
    expect(start.toISOString()).toBe(`${stay.calendarStart}T00:00:00.000Z`);
    const expectedEnd = new Date(start);
    expectedEnd.setUTCDate(expectedEnd.getUTCDate() + 90);
    expect(end).toEqual(expectedEnd);
    expect(bookingQuery).toEqual({
      where: {
        unitId: { in: ["unit-1", "unit-2"] },
        status: { in: ["PENDING", "CONFIRMED"] },
        checkIn: { lt: end },
        checkOut: { gt: start },
      },
      select: { unitId: true, checkIn: true, checkOut: true, rooms: true },
      take: 2000,
    });
    expect(blockQuery).toEqual({
      where: {
        unitId: { in: ["unit-1", "unit-2"] },
        checkIn: { lt: end },
        checkOut: { gt: start },
      },
      select: { unitId: true, checkIn: true, checkOut: true, quantity: true },
      take: 2000,
    });
  });

  it("returns null without querying availability when there are no eligible units", async () => {
    prismaMock.product.findFirst.mockResolvedValue({ id: "stay-1", accommodation: { units: [] } });

    await expect(getStayDetailAvailability("stay-1")).resolves.toBeNull();
    expect(prismaMock.stayBooking.findMany).not.toHaveBeenCalled();
    expect(prismaMock.availabilityBlock.findMany).not.toHaveBeenCalled();
  });
});
