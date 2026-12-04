import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  finalize: vi.fn(),
  getBatch: vi.fn(),
  prepare: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/modules/ticketing", () => ({
  finalizePhysicalTicketBatch: mocks.finalize,
  getPhysicalTicketBatchForIssue: mocks.getBatch,
  preparePhysicalTicketBatch: mocks.prepare,
}));
import { POST } from "@/app/api/organizer/physical-tickets/batches/route.js";

const request = (body) => new Request("https://example.test/api/organizer/physical-tickets/batches", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("PHYSICAL_TICKETS_ENABLED", "true");
  mocks.auth.mockResolvedValue({ userId: "organizer-1" });
  mocks.finalize.mockImplementation(async (id) => ({ ...batch, id, status: "READY" }));
  mocks.prepare.mockResolvedValue(batch);
});

afterEach(() => vi.unstubAllEnvs());

const batch = {
  id: "batch-1",
  status: "PENDING",
  quantity: 10,
  batchNumber: 1,
  tierPriceKes: 200,
  tickets: [{ shortCode: "CGT-ABCD-EFGH" }],
};

describe("physical ticket batch route", () => {
  it("preserves the legacy PDF POST while the feature is off", async () => {
    vi.stubEnv("PHYSICAL_TICKETS_ENABLED", "false");
    const response = await POST(request({ quantity: 10 }));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://example.test/api/tickets/download");
    expect(mocks.auth).not.toHaveBeenCalled();
    expect(mocks.prepare).not.toHaveBeenCalled();
  });

  it("requires authentication and validates idempotency and quantity", async () => {
    mocks.auth.mockResolvedValueOnce({ userId: null });
    expect((await POST(request({}))).status).toBe(401);
    expect((await POST(request({ eventId: "e1", tierId: "t1", requestId: "short", quantity: 10 }))).status).toBe(400);
    expect(mocks.prepare).not.toHaveBeenCalled();
  });

  it("creates and finalizes a pay-first batch without returning ticket codes", async () => {
    const response = await POST(request({
      eventId: "event-1",
      tierId: "tier-1",
      requestId: "request-id-0123456789",
      quantity: 10,
    }));
    expect(response.status).toBe(200);
    expect(mocks.prepare).toHaveBeenCalledWith("organizer-1", {
      eventId: "event-1",
      tierId: "tier-1",
      quantity: 10,
      requestId: "request-id-0123456789",
      payFirst: true,
    });
    expect(mocks.finalize).toHaveBeenCalledWith("batch-1");
    expect(await response.json()).toEqual({
      batchId: "batch-1",
      batchNumber: 1,
      quantity: 10,
      warnings: [],
    });
  });

  it("rejects existing legacy batches for pay-first metadata", async () => {
    mocks.prepare.mockResolvedValueOnce({ ...batch, tierPriceKes: null });
    const response = await POST(request({
      eventId: "event-1",
      tierId: "tier-1",
      requestId: "request-id-0123456789",
      quantity: 10,
    }));
    expect(response.status).toBe(409);
    expect(mocks.finalize).not.toHaveBeenCalled();
  });

  it("warns about non-multiples of ten and large batch PDF splitting", async () => {
    mocks.prepare.mockResolvedValueOnce({ ...batch, status: "READY", quantity: 501 });
    const response = await POST(request({
      eventId: "event-1",
      tierId: "tier-1",
      requestId: "request-id-0123456789",
      quantity: 501,
    }));
    expect((await response.json()).warnings).toEqual([
      "For easier printing, choose a quantity in multiples of 10.",
      "This batch will need to be split into smaller PDF files when downloaded.",
    ]);
  });
});
