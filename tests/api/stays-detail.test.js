import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getStayDetailAvailability: vi.fn(),
}));

vi.mock("@/modules/stays", async (importOriginal) => ({
  ...await importOriginal(),
  getStayDetailAvailability: mocks.getStayDetailAvailability,
}));

import { GET } from "@/app/api/stays/[productId]/route.js";

describe("stay detail route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns the product, active units, bookings, blocks, and calendar start", async () => {
    const product = { id: "stay-1", accommodation: { units: [{ id: "unit-1" }] } };
    const bookings = [{ unitId: "unit-1", rooms: 1 }];
    const blocks = [{ unitId: "unit-1", quantity: 1 }];
    const stay = {
      product,
      units: product.accommodation.units,
      bookings,
      blocks,
      calendarStart: "2026-10-20",
    };
    mocks.getStayDetailAvailability.mockResolvedValue(stay);

    const response = await GET(
      new Request("https://example.test/api/stays/stay-1"),
      { params: Promise.resolve({ productId: "stay-1" }) },
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(stay);
    expect(mocks.getStayDetailAvailability).toHaveBeenCalledWith("stay-1");
  });

  it("returns the existing 404 response when the product has no eligible units", async () => {
    mocks.getStayDetailAvailability.mockResolvedValue(null);

    const response = await GET(
      new Request("https://example.test/api/stays/stay-1"),
      { params: Promise.resolve({ productId: "stay-1" }) },
    );

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: "Stay not found" });
    expect(mocks.getStayDetailAvailability).toHaveBeenCalledWith("stay-1");
  });
});
