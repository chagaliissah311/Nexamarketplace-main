import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ default: { product: { findMany: mocks.findMany } } }));

import { listOwnerStoreProducts } from "@/modules/catalog";
import { findProducts } from "@/modules/catalog/product-query.service.js";

describe("seller product dashboard query", () => {
  beforeEach(() => vi.clearAllMocks());

  it("selects only seller-screen fields and derives booked counts", async () => {
    mocks.findMany.mockResolvedValue([{
      id: "product-1",
      rating: [{ rating: 5, review: "Great", createdAt: new Date(), user: { name: "Buyer", image: null } }],
      bookingSlots: [{ id: "slot-1" }, { id: "slot-2" }],
    }]);

    const result = await listOwnerStoreProducts("store-1", null, 20);
    const query = mocks.findMany.mock.calls[0][0];
    expect(query.where).toEqual({ storeId: "store-1", event: { is: null } });

    expect(query.select).toMatchObject({
      id: true,
      name: true,
      description: true,
      rating: { select: { rating: true, review: true, createdAt: true } },
      bookingSlots: { select: { id: true } },
    });
    expect(query.include).toBeUndefined();
    expect(query.select.archivedAt).toBeUndefined();
    expect(result.products[0].bookedCount).toBe(2);
    expect(result.hasMore).toBe(false);
  });

  it("keeps event-backed products available for admin tracking", async () => {
    mocks.findMany.mockResolvedValue([{ id: "event-product" }]);
    const result = await findProducts({ role: "ADMIN" });
    expect(mocks.findMany.mock.calls[0][0].where).toEqual({});
    expect(result.products).toEqual([{ id: "event-product" }]);
  });
});
