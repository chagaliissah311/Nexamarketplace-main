import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  product: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    update: vi.fn(),
  },
  $transaction: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ default: prismaMock }));

import { listOwnerStoreProducts, setOwnedProductAvailability } from "@/modules/catalog";

describe("store-scoped catalog access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("limits the vendor product feed to the selected store", async () => {
    prismaMock.product.findMany.mockResolvedValue([]);

    await listOwnerStoreProducts("landlord-1", null, 20);

    expect(prismaMock.product.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { storeId: "landlord-1", event: { is: null } },
    }));
  });

  it("prevents writes to a product outside the selected store", async () => {
    const tx = {
      product: {
        findFirst: vi.fn().mockResolvedValue(null),
        update: vi.fn(),
      },
    };
    prismaMock.$transaction.mockImplementation((operation) => operation(tx));

    const result = await setOwnedProductAvailability("landlord-1", "general-product-1", false);

    expect(result).toBeNull();
    expect(tx.product.findFirst).toHaveBeenCalledWith({
      where: { id: "general-product-1", storeId: "landlord-1" },
      select: { id: true },
    });
    expect(tx.product.update).not.toHaveBeenCalled();
  });
});
