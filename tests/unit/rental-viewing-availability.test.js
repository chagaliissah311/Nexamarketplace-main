import { beforeEach, describe, expect, it, vi } from "vitest";

const { findRentalById, getPublicStore, createViewing, createRentalSlot } = vi.hoisted(() => ({
  findRentalById: vi.fn(),
  getPublicStore: vi.fn(),
  createViewing: vi.fn(),
  createRentalSlot: vi.fn(),
}));

vi.mock("@/modules/rentals/index.js", () => ({ findRentalById }));
vi.mock("@/modules/stores/index.js", () => ({ getPublicStore }));
vi.mock("@/modules/bookings/bookings.repository.js", () => ({
  createRentalSlot,
  createViewing,
  findActiveViewing: vi.fn().mockResolvedValue(null),
  findOwnedProductAvailability: vi.fn(),
  findProductBookingSlots: vi.fn(),
  findUpcomingRentalSlots: vi.fn(),
  setOwnedProductAvailability: vi.fn(),
}));

import { requestRentalSlot, requestRentalViewing } from "@/modules/bookings/bookings.service.js";

function slotDates() {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() + 1);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  return { startDate: start.toISOString(), endDate: end.toISOString() };
}

describe("requesting a viewing against rental availability", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    [{ availableUnits: 0, availabilityPaused: false, isAvailable: true }, "fully booked"],
    [{ availableUnits: 2, availabilityPaused: true, isAvailable: true }, "paused"],
  ])("rejects a %s listing before creating the existing viewing order", async (availability) => {
    findRentalById.mockResolvedValue({ id: "rental-1", storeId: "store-1", ...availability });

    await expect(requestRentalViewing("guest-1", { rentalId: "rental-1", phone: "254700000000" }))
      .rejects.toThrow("not available for viewing");
    expect(createViewing).not.toHaveBeenCalled();
    expect(getPublicStore).not.toHaveBeenCalled();
  });

  it("continues to use the existing viewing flow for an available listing", async () => {
    findRentalById.mockResolvedValue({ id: "rental-1", name: "Home", storeId: "store-1", viewingFee: 200, isAvailable: true, availableUnits: 2, availabilityPaused: false });
    getPublicStore.mockResolvedValue({ id: "store-1", userId: "landlord-1", isActive: true, status: "active" });
    createViewing.mockResolvedValue({ id: "order-1" });

    const result = await requestRentalViewing("guest-1", { rentalId: "rental-1", phone: "254700000000" });

    expect(result.order.id).toBe("order-1");
    expect(createViewing).toHaveBeenCalledTimes(1);
  });

  it.each([
    [{ availableUnits: 0, availabilityPaused: false, isAvailable: true }, "fully booked"],
    [{ availableUnits: 2, availabilityPaused: true, isAvailable: true }, "paused"],
  ])("rejects a %s listing before creating a legacy slot", async (availability) => {
    findRentalById.mockResolvedValue({ id: "rental-1", storeId: "store-1", ...availability });
    await expect(requestRentalSlot("guest-1", { productId: "rental-1", ...slotDates() }))
      .rejects.toThrow("not available for viewing");
    expect(createRentalSlot).not.toHaveBeenCalled();
    expect(getPublicStore).not.toHaveBeenCalled();
  });

  it("rejects the listing owner from creating a legacy date slot", async () => {
    findRentalById.mockResolvedValue({ id: "rental-1", storeId: "store-1", isAvailable: true, availableUnits: 1, availabilityPaused: false });
    getPublicStore.mockResolvedValue({ id: "store-1", userId: "owner-1", isActive: true, status: "active" });
    await expect(requestRentalSlot("owner-1", { productId: "rental-1", ...slotDates() }))
      .rejects.toThrow("You cannot book your own property");
    expect(createRentalSlot).not.toHaveBeenCalled();
  });

  it("creates a legacy date slot for an available listing not owned by the guest", async () => {
    findRentalById.mockResolvedValue({ id: "rental-1", storeId: "store-1", isAvailable: true, availableUnits: 2, availabilityPaused: false });
    getPublicStore.mockResolvedValue({ id: "store-1", userId: "landlord-1", isActive: true, status: "active" });
    createRentalSlot.mockResolvedValue({ id: "slot-1" });
    const dates = slotDates();
    await expect(requestRentalSlot("guest-1", { productId: "rental-1", ...dates })).resolves.toEqual({ id: "slot-1" });
    expect(createRentalSlot).toHaveBeenCalledOnce();
  });
});
