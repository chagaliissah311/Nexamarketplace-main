import { beforeEach, describe, expect, it, vi } from "vitest";

const { prisma } = vi.hoisted(() => ({
  prisma: { $transaction: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ default: prisma }));

const { createViewing } = await import("../../modules/bookings/bookings.repository.js");

const bookingData = {
  order: { userId: "buyer", storeId: "store", total: 200 },
  slot: {
    productId: "rental",
    buyerId: "buyer",
    startDate: new Date("2026-10-01T10:00:00Z"),
    endDate: new Date("2026-10-01T11:00:00Z"),
  },
};

describe("createViewing", () => {
  beforeEach(() => vi.resetAllMocks());

  it("rejects an overlapping active slot before creating an order", async () => {
    const tx = {
      bookingSlot: { findFirst: vi.fn().mockResolvedValue({ id: "existing" }) },
      order: { create: vi.fn() },
    };
    prisma.$transaction.mockImplementation(async (work) => work(tx));

    await expect(createViewing(bookingData)).rejects.toThrow("CONFLICT");
    expect(tx.order.create).not.toHaveBeenCalled();
  });

  it("maps serializable transaction conflicts to the booking conflict error", async () => {
    prisma.$transaction.mockRejectedValue({ code: "P2034" });

    await expect(createViewing(bookingData)).rejects.toThrow("CONFLICT");
  });
});