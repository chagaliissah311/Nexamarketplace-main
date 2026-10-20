import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    product: {
      create: vi.fn(),
      findFirst: vi.fn(),
      updateMany: vi.fn(),
    },
    store: { findUnique: vi.fn() },
  },
}));

vi.mock("@/lib/prisma", () => ({ default: prismaMock }));

import { createRental, updateAvailability } from "@/modules/rentals/rental-management.service.js";

describe("long-term rental availability", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates new rental inventory with the landlord-declared total", async () => {
    prismaMock.store.findUnique.mockResolvedValue({ id: "store-owner" });
    prismaMock.product.create.mockImplementation(async ({ data }) => data);

    const created = await createRental("clerk-owner", {
      name: "Homes",
      description: "Homes",
      price: 12000,
      location: "Nairobi",
      images: [],
      totalUnits: 4,
    });

    expect(created.totalUnits).toBe(4);
    expect(created.availableUnits).toBe(4);
    expect(created.availabilityUpdatedAt).toBeInstanceOf(Date);
    expect(created.category).toBe("KENYAN_RENTAL_HOUSES");
  });

  it("rejects unsafe or invalid configured counts without writing", async () => {
    const result = await updateAvailability({
      rentalId: "rental-1",
      storeId: "store-owner",
      action: "CONFIGURE",
      totalUnits: 2,
      availableUnits: 3,
    });

    expect(result).toEqual({ ok: false, reason: "INVALID_COUNT" });
    expect(prismaMock.product.updateMany).not.toHaveBeenCalled();
  });

  it("keeps legacy listings unconfigured until the landlord explicitly sets both counts", async () => {
    prismaMock.product.findFirst.mockResolvedValue({ totalUnits: null, availableUnits: null });

    const result = await updateAvailability({
      rentalId: "legacy-rental",
      storeId: "store-owner",
      action: "SET_AVAILABLE",
      value: 1,
    });

    expect(result).toEqual({ ok: false, reason: "NOT_CONFIGURED" });
    expect(prismaMock.product.updateMany).not.toHaveBeenCalled();
  });

  it("increments with an atomic compare-and-swap predicate scoped to the owner", async () => {
    prismaMock.product.findFirst
      .mockResolvedValueOnce({ totalUnits: 4, availableUnits: 1, availabilityUpdatedAt: new Date(), availabilityPaused: false })
      .mockResolvedValueOnce({ id: "rental-1", totalUnits: 4, availableUnits: 2 });
    prismaMock.product.updateMany.mockResolvedValue({ count: 1 });

    const result = await updateAvailability({ rentalId: "rental-1", storeId: "store-owner", action: "INCREMENT" });

    expect(result.ok).toBe(true);
    expect(prismaMock.product.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        id: "rental-1",
        storeId: "store-owner",
        category: "KENYAN_RENTAL_HOUSES",
        totalUnits: 4,
        availableUnits: 1,
      }),
      data: expect.objectContaining({ availableUnits: { increment: 1 } }),
    }));
  });

  it("does not decrement below zero or increment above the declared total", async () => {
    prismaMock.product.findFirst
      .mockResolvedValueOnce({ totalUnits: 2, availableUnits: 0 })
      .mockResolvedValueOnce({ totalUnits: 2, availableUnits: 2 });

    await expect(updateAvailability({ rentalId: "rental-1", storeId: "store-owner", action: "DECREMENT" }))
      .resolves.toEqual({ ok: false, reason: "AT_MINIMUM" });
    await expect(updateAvailability({ rentalId: "rental-1", storeId: "store-owner", action: "INCREMENT" }))
      .resolves.toEqual({ ok: false, reason: "AT_MAXIMUM" });
    expect(prismaMock.product.updateMany).not.toHaveBeenCalled();
  });

  it("rejects stale concurrent edits and listings not owned by the acting store", async () => {
    prismaMock.product.findFirst
      .mockResolvedValueOnce({ totalUnits: 3, availableUnits: 1 })
      .mockResolvedValueOnce(null);
    prismaMock.product.updateMany.mockResolvedValue({ count: 0 });

    await expect(updateAvailability({ rentalId: "rental-1", storeId: "store-owner", action: "DECREMENT" }))
      .resolves.toEqual({ ok: false, reason: "CONFLICT" });
    await expect(updateAvailability({ rentalId: "someone-elses-rental", storeId: "store-owner", action: "SET_AVAILABLE", value: 1 }))
      .resolves.toEqual({ ok: false, reason: "NOT_FOUND" });

    expect(prismaMock.product.updateMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.product.findFirst).toHaveBeenLastCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: "someone-elses-rental", storeId: "store-owner" }),
    }));
  });
});
