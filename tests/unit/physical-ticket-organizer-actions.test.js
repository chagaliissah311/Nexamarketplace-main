import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  cashPaid: vi.fn(),
  recheckPayment: vi.fn(),
  voidTicket: vi.fn(),
  voidBatch: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/modules/ticketing", () => ({
  markPhysicalTicketCashPaid: mocks.cashPaid,
  recheckPhysicalTicketPayment: mocks.recheckPayment,
  voidPhysicalTicket: mocks.voidTicket,
  voidPhysicalTicketBatch: mocks.voidBatch,
}));

import { POST } from "@/app/api/organizer/physical-tickets/actions/route.js";

function request(body) {
  return new Request("https://example.test/api/organizer/physical-tickets/actions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("PHYSICAL_TICKETS_ENABLED", "true");
  mocks.auth.mockResolvedValue({ userId: "organizer-1" });
  mocks.cashPaid.mockResolvedValue({ id: "ticket-1", shortCode: "CGT-ABCD-EFGH" });
  mocks.recheckPayment.mockResolvedValue({ handled: true, settled: true, status: "SUCCESS" });
  mocks.voidTicket.mockResolvedValue({ id: "ticket-1", shortCode: "CGT-ABCD-EFGH" });
  mocks.voidBatch.mockResolvedValue({ id: "batch-1", voidedCount: 2 });
});

afterEach(() => vi.unstubAllEnvs());

describe("physical ticket organizer actions route", () => {
  it("is unavailable while the feature flag is off", async () => {
    vi.stubEnv("PHYSICAL_TICKETS_ENABLED", "false");

    const response = await POST(request({ action: "cash-paid", ticketId: "ticket-1" }));

    expect(response.status).toBe(404);
    expect(mocks.auth).not.toHaveBeenCalled();
    expect(mocks.cashPaid).not.toHaveBeenCalled();
  });

  it("requires an authenticated organizer", async () => {
    mocks.auth.mockResolvedValueOnce({ userId: null });

    const response = await POST(request({ action: "cash-paid", ticketId: "ticket-1" }));

    expect(response.status).toBe(401);
    expect(mocks.cashPaid).not.toHaveBeenCalled();
  });

  it("dispatches cash payment and void actions without accepting an amount", async () => {
    const cashResponse = await POST(request({ action: "cash-paid", ticketId: "ticket-1", amount: 1 }));
    const voidResponse = await POST(request({
      action: "void-ticket",
      ticketId: "ticket-1",
      reason: "Payment dispute",
    }));

    expect(cashResponse.status).toBe(200);
    expect(voidResponse.status).toBe(200);
    expect(mocks.cashPaid).toHaveBeenCalledWith("organizer-1", "ticket-1");
    expect(mocks.voidTicket).toHaveBeenCalledWith("organizer-1", "ticket-1", "Payment dispute");
    expect(await cashResponse.json()).toMatchObject({ ok: true, shortCode: "CGT-ABCD-EFGH" });
  });

  it("rechecks the pending ticket's payment without accepting an attempt ID", async () => {
    const response = await POST(request({
      action: "recheck-payment",
      ticketId: "ticket-1",
      attemptId: "untrusted-client-value",
    }));

    expect(response.status).toBe(200);
    expect(mocks.recheckPayment).toHaveBeenCalledWith("organizer-1", "ticket-1");
    expect(await response.json()).toMatchObject({ status: "SUCCESS", settled: true });
  });

  it("validates and dispatches batch voiding", async () => {
    expect((await POST(request({ action: "void-batch", batchId: "batch-1", reason: "" }))).status).toBe(400);

    const response = await POST(request({
      action: "void-batch",
      batchId: "batch-1",
      reason: "Cancelled batch",
    }));

    expect(response.status).toBe(200);
    expect(mocks.voidBatch).toHaveBeenCalledWith("organizer-1", "batch-1", "Cancelled batch");
  });

  it("maps a ticket state conflict to a safe client response", async () => {
    mocks.cashPaid.mockRejectedValueOnce(new Error("PHYSICAL_TICKET_ATTEMPT_EXISTS"));

    const response = await POST(request({ action: "cash-paid", ticketId: "ticket-1" }));

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: "This ticket or batch can no longer be changed in that way.",
    });
  });
});
