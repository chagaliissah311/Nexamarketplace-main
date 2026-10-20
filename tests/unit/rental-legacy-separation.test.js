import { describe, expect, it, vi } from "vitest";

const { product } = vi.hoisted(() => ({ product: { findFirst: vi.fn(), findMany: vi.fn(), count: vi.fn() } }));
vi.mock("@/lib/prisma", () => ({ default: { product } }));

import { findRentalById } from "@/modules/rentals/rentals.repository.js";
import { listPublicRentals } from "@/modules/rentals/rentals.service.js";

describe("legacy rentals stay separate from date-based stays", () => {
  it("scopes viewing lookups to products without an accommodation profile", async () => {
    product.findFirst.mockResolvedValue(null);
    await findRentalById("short-stay-product");
    expect(product.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "short-stay-product", category: "KENYAN_RENTAL_HOUSES", accommodation: null } }));
  });

  it("keeps accommodation listings out of the long-term public query and count", async () => {
    product.findMany.mockResolvedValue([]);
    product.count.mockResolvedValue(0);
    await listPublicRentals();
    expect(product.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { AND: [{ category: "KENYAN_RENTAL_HOUSES" }, { isAvailable: true, availabilityPaused: false, accommodation: null }] } }));
    expect(product.count).toHaveBeenCalledWith({ where: { AND: [{ category: "KENYAN_RENTAL_HOUSES" }, { isAvailable: true, availabilityPaused: false, accommodation: null }] } });
  });
});
