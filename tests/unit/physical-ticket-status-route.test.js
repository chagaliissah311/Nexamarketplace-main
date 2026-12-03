import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  checkRateLimit: vi.fn(),
  getSummary: vi.fn(),
}));

vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit: mocks.checkRateLimit }));
vi.mock("@/modules/ticketing", () => ({ getPhysicalTicketPublicSummary: mocks.getSummary }));

import { GET } from "@/app/api/physical-tickets/public/status/route.js";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("PHYSICAL_TICKETS_ENABLED", "true");
  mocks.checkRateLimit.mockResolvedValue({ allowed: true });
  mocks.getSummary.mockResolvedValue({ paymentStatus: "PENDING", isVoided: false });
});

afterEach(() => vi.unstubAllEnvs());

describe("physical ticket public status route", () => {
  it("returns only a payment state for a valid public code", async () => {
    const response = await GET(new Request(
      "https://example.test/api/physical-tickets/public/status?code=CGT-ABCD-EFGH",
      { headers: { "x-forwarded-for": "192.0.2.10" } },
    ));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "PENDING" });
    expect(mocks.checkRateLimit).toHaveBeenCalledWith(
      "physical-ticket-status:CGT-ABCD-EFGH:192.0.2.10",
      40,
      60_000,
      { failClosed: true },
    );
  });

  it("maps voided tickets and hides legacy/missing tickets", async () => {
    mocks.getSummary.mockResolvedValueOnce({ paymentStatus: "PAID", isVoided: true });
    expect((await GET(new Request(
      "https://example.test/api/physical-tickets/public/status?code=CGT-ABCD-EFGH",
    ))).status).toBe(200);

    mocks.getSummary.mockResolvedValueOnce(null);
    expect((await GET(new Request(
      "https://example.test/api/physical-tickets/public/status?code=CGT-JKLM-NPQR",
    ))).status).toBe(404);
  });

  it("rejects malformed codes and is unavailable with the flag off", async () => {
    expect((await GET(new Request(
      "https://example.test/api/physical-tickets/public/status?code=invalid",
    ))).status).toBe(404);
    vi.stubEnv("PHYSICAL_TICKETS_ENABLED", "false");
    expect((await GET(new Request(
      "https://example.test/api/physical-tickets/public/status?code=CGT-ABCD-EFGH",
    ))).status).toBe(404);
  });
});
