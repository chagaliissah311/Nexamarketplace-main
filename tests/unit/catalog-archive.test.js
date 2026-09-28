import { beforeEach, describe, expect, it, vi } from "vitest";

const { prisma } = vi.hoisted(() => ({
  prisma: { $transaction: vi.fn(), product: { findUnique: vi.fn(), update: vi.fn(), delete: vi.fn() } },
}));

vi.mock("@/lib/prisma", () => ({ default: prisma }));

import { archiveCatalogProduct } from "@/modules/catalog/catalog.repository.js";

describe("catalog product archive", () => {
  const tx = { product: { findUnique: vi.fn(), update: vi.fn(), delete: vi.fn() } };

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.$transaction.mockImplementation((work) => work(tx));
    tx.product.findUnique.mockResolvedValue({ id: "product-1", storeId: "store-1" });
    tx.product.update.mockResolvedValue({ id: "product-1", storeId: "store-1", archivedAt: new Date() });
  });

  it("hides the product without deleting order-linked history", async () => {
    await expect(archiveCatalogProduct("product-1")).resolves.toMatchObject({ storeId: "store-1", archivedAt: expect.any(Date) });

    expect(tx.product.update).toHaveBeenCalledWith({ where: { id: "product-1" }, data: { archivedAt: expect.any(Date) } });
    expect(tx.product.delete).not.toHaveBeenCalled();
  });

  it("returns null when the product does not exist", async () => {
    tx.product.findUnique.mockResolvedValue(null);

    await expect(archiveCatalogProduct("missing-product")).resolves.toBeNull();
    expect(tx.product.update).not.toHaveBeenCalled();
  });
});