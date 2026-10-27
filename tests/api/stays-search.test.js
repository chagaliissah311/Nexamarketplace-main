import { beforeEach, describe, expect, it, vi } from "vitest";

const { checkRateLimit, getCachedStaySearch, listStayProducts } = vi.hoisted(() => ({
  checkRateLimit: vi.fn(),
  getCachedStaySearch: vi.fn(),
  listStayProducts: vi.fn(),
}));

vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit }));
vi.mock("@/modules/stays", async (importOriginal) => ({
  ...await importOriginal(),
  listStayProducts,
  getCachedStaySearch,
}));

import { GET } from "@/app/api/stays/route.js";

describe("stays search route pagination", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkRateLimit.mockResolvedValue({ allowed: true });
    getCachedStaySearch.mockImplementation((_options, load) => load());
    listStayProducts.mockResolvedValue([]);
  });

  it("caps both page number and page size before building the database query", async () => {
    const response = await GET(new Request("https://example.test/api/stays?page=999999&pageSize=500"));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ stays: [], page: 1000, pageSize: 24 });
    expect(listStayProducts).toHaveBeenCalledWith(expect.objectContaining({ take: 24, skip: 23_976 }));
  });

  it("uses defaults for malformed pagination inputs", async () => {
    const response = await GET(new Request("https://example.test/api/stays?page=1e9&pageSize=-2"));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ page: 1, pageSize: 24 });
    expect(listStayProducts).toHaveBeenCalledWith(expect.objectContaining({ take: 24, skip: 0 }));
  });

  it("passes normalized search inputs and pagination through the cache", async () => {
    const response = await GET(new Request("https://example.test/api/stays?location=Nairobi&page=3&pageSize=8"));
    expect(response.status).toBe(200);
    expect(getCachedStaySearch).toHaveBeenCalledWith(expect.objectContaining({ location: "Nairobi", page: 3, pageSize: 8 }), expect.any(Function));
    expect(listStayProducts).toHaveBeenCalledWith(expect.objectContaining({ take: 8, skip: 16 }));
  });

  it("accepts a 90-night search and rejects 91 nights and ten-year ranges before searching", async () => {
    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);
    start.setUTCDate(start.getUTCDate() + 1);
    const checkIn = start.toISOString().slice(0, 10);
    const endDate = (nights) => {
      const date = new Date(start);
      date.setUTCDate(date.getUTCDate() + nights);
      return date.toISOString().slice(0, 10);
    };
    const accepted = await GET(new Request(`https://example.test/api/stays?checkIn=${checkIn}&checkOut=${endDate(90)}`));
    expect(accepted.status).toBe(200);
    expect(listStayProducts).toHaveBeenCalledOnce();

    vi.clearAllMocks();
    checkRateLimit.mockResolvedValue({ allowed: true });
    getCachedStaySearch.mockImplementation((_options, load) => load());
    listStayProducts.mockResolvedValue([]);
    const tooLong = await GET(new Request(`https://example.test/api/stays?checkIn=${checkIn}&checkOut=${endDate(91)}`));
    expect(tooLong.status).toBe(400);
    const tenYearEnd = new Date(`${checkIn}T00:00:00.000Z`);
    tenYearEnd.setUTCFullYear(tenYearEnd.getUTCFullYear() + 10);
    const tenYear = await GET(new Request(`https://example.test/api/stays?checkIn=${checkIn}&checkOut=${tenYearEnd.toISOString().slice(0, 10)}`));
    expect(tenYear.status).toBe(400);
    expect(listStayProducts).not.toHaveBeenCalled();
    expect(getCachedStaySearch).not.toHaveBeenCalled();
  });
});
