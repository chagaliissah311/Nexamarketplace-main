import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  checkRateLimit: vi.fn(),
  getStatus: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit: mocks.checkRateLimit }));
vi.mock("@/modules/fundraising", () => ({ getFundraisingDonationStatusForDonor: mocks.getStatus }));

import { GET } from "@/app/api/fundraising/donations/[donationId]/route.js";

describe("fundraising donation status endpoint", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.checkRateLimit.mockResolvedValue({ allowed: true });
  });

  it("requires authentication before looking up donation status", async () => {
    mocks.auth.mockResolvedValue({ userId: null });

    const response = await GET(new Request("https://example.test/api/fundraising/donations/donation-1"), { params: Promise.resolve({ donationId: "donation-1" }) });

    expect(response.status).toBe(401);
    expect(mocks.getStatus).not.toHaveBeenCalled();
  });

  it("returns the donor-owned persisted server status", async () => {
    mocks.auth.mockResolvedValue({ userId: "donor-1" });
    mocks.getStatus.mockResolvedValue({ id: "donation-1", status: "confirmed" });

    const response = await GET(new Request("https://example.test/api/fundraising/donations/donation-1"), { params: Promise.resolve({ donationId: "donation-1" }) });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ id: "donation-1", status: "confirmed" });
    expect(mocks.getStatus).toHaveBeenCalledWith("donation-1", "donor-1");
  });
});