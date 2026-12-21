import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  default: { $transaction: vi.fn() },
}));
vi.mock("@/modules/earnings", () => ({ recordRefundDebit: vi.fn() }));
vi.mock("@/modules/ambassadors/index.js", () => ({
  adjustCommissionForRefund: vi.fn(),
  reverseEventCommissions: vi.fn(),
  toMinorUnits: vi.fn(),
}));

describe("updateOrganizerEvent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("updates the linked product date and venue with the event", async () => {
    const prisma = (await import("@/lib/prisma")).default;
    const event = { id: "event_1" };
    const tx = {
      event: { update: vi.fn().mockResolvedValue(event) },
      product: { update: vi.fn().mockResolvedValue({ id: "product_1" }) },
    };
    prisma.$transaction.mockImplementation((callback) => callback(tx));

    const { updateOrganizerEvent } = await import("@/modules/entertainment/entertainment.repository.js");
    const startsAt = new Date("2027-01-30T06:30:00.000Z");
    const data = {
      title: "Campus Got Talent",
      description: "A live campus talent show",
      venue: "Forestry Grounds",
      startsAt,
    };

    await expect(updateOrganizerEvent("event_1", "store_1", "product_1", data)).resolves.toBe(event);

    expect(tx.event.update).toHaveBeenCalledWith({
      where: { id: "event_1", storeId: "store_1" },
      data,
    });
    expect(tx.product.update).toHaveBeenCalledWith({
      where: { id: "product_1", storeId: "store_1" },
      data: {
        name: "Campus Got Talent",
        description: "A live campus talent show",
        eventDate: startsAt,
        location: "Forestry Grounds",
      },
    });
  });
});
