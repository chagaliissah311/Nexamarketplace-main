import { describe, expect, it, vi } from "vitest";
import { reserveTicketTierInventory } from "@/modules/payments/payments.repository.js";

function transaction() {
  return {
    $queryRaw: vi.fn().mockResolvedValue([{ id: "tier-1", soldCount: 0, capacity: 100 }]),
    eventTicketTier: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
  };
}

describe("bundle settlement inventory", () => {
  it("locks five admissions per bundle at settlement", async () => {
    const tx = transaction();
    const orders = [{ orderItems: [{
      ticketTierId: "tier-1",
      quantity: 2,
      bundles: [{ id: "bundle-1" }, { id: "bundle-2" }],
    }] }];

    await expect(reserveTicketTierInventory(tx, orders)).resolves.toBe(true);

    expect(tx.eventTicketTier.updateMany).toHaveBeenCalledWith({
      where: { id: "tier-1", soldCount: 0 },
      data: { soldCount: { increment: 10 } },
    });
  });

  it("keeps ordinary order item settlement quantity unchanged", async () => {
    const tx = transaction();
    await reserveTicketTierInventory(tx, [{ orderItems: [{ ticketTierId: "tier-1", quantity: 2, bundles: [] }] }]);
    expect(tx.eventTicketTier.updateMany).toHaveBeenCalledWith({
      where: { id: "tier-1", soldCount: 0 },
      data: { soldCount: { increment: 2 } },
    });
  });

  it("rejects settlement when capacity cannot fit every pass", async () => {
    const tx = transaction();
    tx.$queryRaw.mockResolvedValue([{ id: "tier-1", soldCount: 0, capacity: 24 }]);
    const result = await reserveTicketTierInventory(tx, [{ orderItems: [{
      ticketTierId: "tier-1",
      quantity: 5,
      bundles: Array.from({ length: 5 }, (_, index) => ({ id: `bundle-${index}` })),
    }] }]);
    expect(result).toBe(false);
    expect(tx.eventTicketTier.updateMany).not.toHaveBeenCalled();
  });
});