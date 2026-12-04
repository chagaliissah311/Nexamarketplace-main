import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  getBatch: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/modules/ticketing", () => ({
  getPhysicalTicketBatchForIssue: mocks.getBatch,
}));

import { GET } from "@/app/api/organizer/physical-tickets/batches/[batchId]/codes/route.js";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("PHYSICAL_TICKETS_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_BASE_URL", "https://nexaafriqa.com");
  mocks.auth.mockResolvedValue({ userId: "organizer-1" });
});

afterEach(() => vi.unstubAllEnvs());

describe("authorized pay-first batch code route", () => {
  it("returns saved event, tier, price, and short codes only for a ready pay-first batch", async () => {
    mocks.getBatch.mockResolvedValue({
      id: "batch-1",
      batchNumber: 3,
      label: null,
      quantity: 2,
      status: "READY",
      tierPriceKes: "300.00",
      event: {
        title: "Campus Got Talent",
        venue: "Forestry Grounds, University of Eldoret Main Campus",
        startsAt: new Date("2026-12-03T16:00:00.000Z"),
      },
      tier: { id: "tier-1", name: "Student" },
      tickets: [
        { id: "ticket-1", shortCode: "CGT-ABCD-EFGH" },
        { id: "ticket-2", shortCode: "CGT-JKLM-NPQR" },
      ],
    });

    const response = await GET(
      new Request("https://example.test/api/organizer/physical-tickets/batches/batch-1/codes"),
      { params: Promise.resolve({ batchId: "batch-1" }) },
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toMatchObject({
      batchId: "batch-1",
      batchNumber: 3,
      quantity: 2,
      tierPriceKes: 300,
      tier: { name: "Student" },
      event: { venue: "Forestry Grounds, University of Eldoret Main Campus" },
      tickets: [
        { shortCode: "CGT-ABCD-EFGH" },
        { shortCode: "CGT-JKLM-NPQR" },
      ],
    });
    expect(mocks.getBatch).toHaveBeenCalledWith("organizer-1", "batch-1", { payFirst: true });
  });

  it("requires authentication and refuses an unfinished or legacy batch", async () => {
    mocks.auth.mockResolvedValueOnce({ userId: null });
    expect((await GET(
      new Request("https://example.test/api/organizer/physical-tickets/batches/batch-1/codes"),
      { params: Promise.resolve({ batchId: "batch-1" }) },
    )).status).toBe(401);

    mocks.auth.mockResolvedValueOnce({ userId: "organizer-1" });
    mocks.getBatch.mockResolvedValueOnce({
      status: "PREPARING",
      tierPriceKes: "300.00",
      tickets: [{ shortCode: "CGT-ABCD-EFGH" }],
    });
    expect((await GET(
      new Request("https://example.test/api/organizer/physical-tickets/batches/batch-1/codes"),
      { params: Promise.resolve({ batchId: "batch-1" }) },
    )).status).toBe(409);
  });

  it("returns 404 while the feature flag is off", async () => {
    vi.stubEnv("PHYSICAL_TICKETS_ENABLED", "false");
    const response = await GET(
      new Request("https://example.test/api/organizer/physical-tickets/batches/batch-1/codes"),
      { params: Promise.resolve({ batchId: "batch-1" }) },
    );
    expect(response.status).toBe(404);
  });
});
