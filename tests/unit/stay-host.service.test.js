import { beforeEach, describe, expect, it, vi } from "vitest";

const { db, invalidateStaySearchCacheMock } = vi.hoisted(() => ({
  db: {
    $transaction: vi.fn(), $queryRaw: vi.fn(),
    store: { findUnique: vi.fn() }, product: { create: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
    accommodation: { create: vi.fn(), update: vi.fn() }, accommodationUnit: { create: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
    ratePlan: { create: vi.fn(), update: vi.fn() }, stayBooking: { findFirst: vi.fn() },
    availabilityBlock: { findFirst: vi.fn(), create: vi.fn(), deleteMany: vi.fn() },
  },
  invalidateStaySearchCacheMock: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/prisma.js", () => ({ default: db }));
vi.mock("@/modules/stays/stay-search-cache.service.js", () => ({ invalidateStaySearchCache: invalidateStaySearchCacheMock }));

import { createHostRoomType, createHostStay, mutateHostStayBlock, updateHostStay, validateStayListing } from "@/modules/stays/stay-host.service.js";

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

const listing = {
  name: "Garden stay", description: "A comfortable home", location: "Nairobi", images: [],
  maxGuests: 4, bedrooms: 2, beds: 3, bathrooms: 2, quantity: 4, checkInTime: "15:00", checkOutTime: "11:00",
  cancellationPolicy: "FLEXIBLE", amenities: ["Wi-Fi", "Kitchen"], houseRules: "No smoking",
  nightlyPrice: "5000", cleaningFee: "500", minNights: 1, maxNights: 14, timezone: "Africa/Nairobi",
};

describe("host stay listings and calendar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.$transaction.mockImplementation((callback) => callback(db));
    db.$queryRaw.mockResolvedValue([{ id: "unit-1" }]);
  });

  it("rejects invalid or client-shaped prices and unsupported amenities", () => {
    expect(() => validateStayListing({ ...listing, nightlyPrice: "0" })).toThrow(/Nightly price/);
    expect(() => validateStayListing({ ...listing, amenities: ["Invented amenity"] })).toThrow(/amenities/);
    expect(() => validateStayListing({ ...listing, maxNights: 0 })).toThrow(/Maximum nights/);
    expect(() => validateStayListing({ ...listing, maxNights: 91 })).toThrow(/Maximum nights/);
    expect(() => validateStayListing({ ...listing, minNights: 91 })).toThrow(/Minimum nights/);
  });

  it("derives the host store from the authenticated Clerk user and stores whole-place unit quantity", async () => {
    db.store.findUnique.mockResolvedValue({ id: "host-store" });
    db.product.create.mockResolvedValue({ id: "stay-product" });
    db.accommodation.create.mockResolvedValue({ id: "accommodation" });
    db.accommodationUnit.create.mockResolvedValue({ id: "whole-place-unit" });
    db.ratePlan.create.mockResolvedValue({ id: "rate" });
    await createHostStay("clerk-host-id", listing);
    expect(db.store.findUnique).toHaveBeenCalledWith({ where: { userId: "clerk-host-id" }, select: { id: true } });
    expect(db.product.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ storeId: "host-store", price: "5000.00" }) }));
    expect(db.accommodation.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ type: "SHORT_STAY", beds: 3, amenities: ["Wi-Fi", "Kitchen"], houseRules: "No smoking" }) }));
    expect(db.accommodationUnit.create).toHaveBeenCalledWith({ data: { accommodationId: "accommodation", name: "Entire place", quantity: 4 } });
    expect(db.ratePlan.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ nightlyPrice: "5000.00", cleaningFee: "500.00", currency: "KES" }) }));
    expect(invalidateStaySearchCacheMock).toHaveBeenCalledOnce();
  });

  it("refuses edits when the listing is not owned by the Clerk user", async () => {
    db.product.findFirst.mockResolvedValue(null);
    await expect(updateHostStay("another-host", "someone-elses-stay", listing)).rejects.toThrow("STAY_NOT_FOUND");
    expect(db.product.update).not.toHaveBeenCalled();
    expect(db.ratePlan.update).not.toHaveBeenCalled();
  });

  it("creates a quantity-backed room type only for the owning hotel's accommodation", async () => {
    db.product.findFirst.mockResolvedValue({ accommodation: { id: "hotel-accommodation" } });
    db.accommodationUnit.create.mockResolvedValue({ id: "room-type-1", quantity: 8 });
    db.ratePlan.create.mockResolvedValue({ id: "room-rate-1" });
    await createHostRoomType("clerk-host", "hotel-product", { name: "Twin room", quantity: 8, nightlyPrice: "3200", cleaningFee: "100", minNights: 1 });
    expect(db.product.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ store: { userId: "clerk-host" }, accommodation: { type: "HOTEL" } }) }));
    expect(db.accommodationUnit.create).toHaveBeenCalledWith({ data: { accommodationId: "hotel-accommodation", name: "Twin room", quantity: 8 } });
    expect(db.ratePlan.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ unitId: "room-type-1", nightlyPrice: "3200.00" }) }));
    expect(invalidateStaySearchCacheMock).toHaveBeenCalledOnce();
  });

  it("locks the unit before checking and refuses a block that would exceed capacity", async () => {
    db.product.findFirst.mockResolvedValue({ accommodation: { units: [{ id: "unit-1" }] } });
    db.accommodationUnit.findUnique.mockResolvedValue({ id: "unit-1", isActive: true, quantity: 1 });
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "unit-1" }])
      .mockResolvedValueOnce([{ id: "unit-1" }])
      .mockResolvedValueOnce([{ available: 0 }]);
    await expect(mutateHostStayBlock("clerk-host", "stay-id", { action: "BLOCK", checkIn: "2026-11-01", checkOut: "2026-11-03" })).rejects.toThrow("DATES_UNAVAILABLE");
    expect(db.$queryRaw).toHaveBeenCalledTimes(3);
    expect(db.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(db.$queryRaw.mock.invocationCallOrder[1]);
    expect(db.$queryRaw.mock.invocationCallOrder[1]).toBeLessThan(db.$queryRaw.mock.invocationCallOrder[2]);
    expect(db.availabilityBlock.create).not.toHaveBeenCalled();
  });

  it("creates non-overlapping blocks inside the unit-lock transaction", async () => {
    db.product.findFirst.mockResolvedValue({ accommodation: { units: [{ id: "unit-1" }] } });
    db.accommodationUnit.findUnique.mockResolvedValue({ id: "unit-1", isActive: true, quantity: 1 });
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "unit-1" }])
      .mockResolvedValueOnce([{ id: "unit-1" }])
      .mockResolvedValueOnce([{ available: 1 }]);
    db.availabilityBlock.create.mockResolvedValue({ id: "block-1" });
    await expect(mutateHostStayBlock("clerk-host", "stay-id", { action: "BLOCK", checkIn: "2026-11-01", checkOut: "2026-11-03", reason: "Maintenance" })).resolves.toEqual({ id: "block-1" });
    expect(db.$queryRaw).toHaveBeenCalledTimes(3);
    expect(db.availabilityBlock.create).toHaveBeenCalledWith({ data: expect.objectContaining({ unitId: "unit-1", quantity: 1, reason: "Maintenance" }) });
    expect(invalidateStaySearchCacheMock).toHaveBeenCalledOnce();
  });

  it("rejects a ten-year block before looking up ownership or locking the unit", async () => {
    const checkIn = dateAfterToday(1);
    const checkOut = new Date(`${checkIn}T00:00:00.000Z`);
    checkOut.setUTCFullYear(checkOut.getUTCFullYear() + 10);
    await expect(mutateHostStayBlock("clerk-host", "stay-id", {
      action: "BLOCK", checkIn, checkOut: checkOut.toISOString().slice(0, 10),
    })).rejects.toThrow("cannot exceed 90 nights");
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(db.product.findFirst).not.toHaveBeenCalled();
  });

  it("allows a 90-night block but rejects 91 nights before database work", async () => {
    const checkIn = dateAfterToday(1);
    db.product.findFirst.mockResolvedValue({ accommodation: { units: [{ id: "unit-1" }] } });
    db.accommodationUnit.findUnique.mockResolvedValue({ id: "unit-1", isActive: true, quantity: 1 });
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "unit-1" }])
      .mockResolvedValueOnce([{ id: "unit-1" }])
      .mockResolvedValueOnce([{ available: 1 }]);
    db.availabilityBlock.create.mockResolvedValue({ id: "ninety-night-block" });
    await expect(mutateHostStayBlock("clerk-host", "stay-id", {
      action: "BLOCK", checkIn, checkOut: datePlusDays(checkIn, 90),
    })).resolves.toMatchObject({ id: "ninety-night-block" });

    db.$transaction.mockClear();
    db.product.findFirst.mockClear();
    await expect(mutateHostStayBlock("clerk-host", "stay-id", {
      action: "BLOCK", checkIn, checkOut: datePlusDays(checkIn, 91),
    })).rejects.toThrow("cannot exceed 90 nights");
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(db.product.findFirst).not.toHaveBeenCalled();
  });

  it("invalidates stay search after changing nightly rates", async () => {
    db.product.findFirst.mockResolvedValue({ id: "stay-id", accommodation: { id: "accommodation-1", units: [{ id: "unit-1" }] } });
    await updateHostStay("clerk-host", "stay-id", listing);
    expect(db.ratePlan.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { unitId: "unit-1" },
      data: expect.objectContaining({ nightlyPrice: "5000.00" }),
    }));
    expect(db.accommodationUnit.update).toHaveBeenCalledWith({
      where: { id: "unit-1" }, data: { name: "Entire place", quantity: 4 },
    });
    expect(invalidateStaySearchCacheMock).toHaveBeenCalledOnce();
  });
});
