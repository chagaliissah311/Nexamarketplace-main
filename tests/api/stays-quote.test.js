import { beforeEach, describe, expect, it, vi } from "vitest";

const { getAvailableUnits, quoteStay } = vi.hoisted(() => ({
  getAvailableUnits: vi.fn(),
  quoteStay: vi.fn(),
}));

vi.mock("@/modules/stays/index.js", async (importOriginal) => ({
  ...await importOriginal(),
  getAvailableUnits,
  quoteStay,
}));

import { GET } from "@/app/api/stays/quote/route.js";

describe("stay quote route date bounds", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects a ten-year range before requesting a quote or checking availability", async () => {
    const checkIn = new Date();
    checkIn.setUTCHours(0, 0, 0, 0);
    checkIn.setUTCDate(checkIn.getUTCDate() + 1);
    const checkOut = new Date(checkIn);
    checkOut.setUTCFullYear(checkOut.getUTCFullYear() + 10);
    const params = new URLSearchParams({
      unitId: "unit-1",
      checkIn: checkIn.toISOString().slice(0, 10),
      checkOut: checkOut.toISOString().slice(0, 10),
    });

    const response = await GET(new Request(`https://example.test/api/stays/quote?${params}`));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: "Stay cannot exceed 90 nights" });
    expect(quoteStay).not.toHaveBeenCalled();
    expect(getAvailableUnits).not.toHaveBeenCalled();
  });
});
