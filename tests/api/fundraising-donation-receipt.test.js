import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), receipt: vi.fn(), generatePdf: vi.fn() }));

vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/modules/fundraising", () => ({
  getFundraisingDonationReceipt: mocks.receipt,
  generateFundraisingDonationReceiptPdf: mocks.generatePdf,
}));

import { GET } from "@/app/api/fundraising/donations/[donationId]/receipt/route.js";

describe("donor receipt download route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockResolvedValue({ userId: "donor-1" });
    mocks.receipt.mockResolvedValue({ id: "donation-1" });
    mocks.generatePdf.mockReturnValue(Buffer.from("%PDF-mock"));
  });

  it("returns a private PDF after a donor-scoped receipt lookup", async () => {
    const response = await GET(new Request("https://example.test/api/fundraising/donations/donation-1/receipt"), { params: Promise.resolve({ donationId: "donation-1" }) });

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("cache-control")).toContain("private");
    expect(mocks.receipt).toHaveBeenCalledWith("donation-1", "donor-1");
  });

  it("does not expose a receipt for another donor or an unconfirmed donation", async () => {
    mocks.receipt.mockResolvedValue(null);
    const response = await GET(new Request("https://example.test/api/fundraising/donations/donation-1/receipt"), { params: Promise.resolve({ donationId: "donation-1" }) });
    expect(response.status).toBe(404);
    expect(mocks.generatePdf).not.toHaveBeenCalled();
  });
});