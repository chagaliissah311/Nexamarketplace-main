import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  verifySignature: vi.fn(),
  settleWebhook: vi.fn(),
}));

vi.mock("@/lib/nexaPay", () => ({
  verifyNexaPayWebhookSignature: mocks.verifySignature,
}));
vi.mock("@/modules/payments", () => ({
  settleNexaPayOrderWebhook: mocks.settleWebhook,
}));

import { POST } from "@/app/api/nexapay/webhook/route.js";

function createRequest(payload = { event: "payment.completed", data: {} }, signature = "valid-signature") {
  return new Request("https://example.test/api/nexapay/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", "x-webhook-signature": signature },
    body: JSON.stringify(payload),
  });
}

describe("Nexus Pay webhook route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXA_PAY_WEBHOOK_SECRET", "test-webhook-secret");
    mocks.verifySignature.mockReturnValue(true);
    mocks.settleWebhook.mockResolvedValue({ handled: true, settled: true });
  });

  afterEach(() => vi.unstubAllEnvs());

  it("rejects webhook requests when the webhook secret is not configured", async () => {
    vi.stubEnv("NEXA_PAY_WEBHOOK_SECRET", "");

    const response = await POST(createRequest());

    expect(response.status).toBe(503);
    expect(mocks.verifySignature).not.toHaveBeenCalled();
    expect(mocks.settleWebhook).not.toHaveBeenCalled();
  });

  it("rejects unsigned payloads before dispatching settlement", async () => {
    mocks.verifySignature.mockReturnValue(false);
    const payload = { event: "payment.completed", data: { checkoutRequestId: "checkout-1" } };

    const response = await POST(createRequest(payload, "invalid-signature"));

    expect(response.status).toBe(401);
    expect(mocks.verifySignature).toHaveBeenCalledWith(payload, "invalid-signature");
    expect(mocks.settleWebhook).not.toHaveBeenCalled();
  });

  it("dispatches verified events to settlement and acknowledges the result", async () => {
    const payload = { event: "payment.completed", data: { checkoutRequestId: "checkout-1" } };

    const response = await POST(createRequest(payload));

    expect(response.status).toBe(200);
    expect(mocks.settleWebhook).toHaveBeenCalledWith(payload);
    await expect(response.json()).resolves.toEqual({ received: true, handled: true, settled: true });
  });

  it("returns a client error when the settlement layer detects an amount mismatch", async () => {
    mocks.settleWebhook.mockResolvedValue({ handled: true, settled: false, amountMismatch: true });

    const response = await POST(createRequest());

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "Payment amount does not match the order" });
  });

  it("reports settlement failures without acknowledging payment", async () => {
    mocks.settleWebhook.mockRejectedValue(new Error("settlement failed"));

    const response = await POST(createRequest());

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ error: "Unable to process payment webhook" });
  });

  it("acknowledges a verified duplicate or already-cleared callback without changing payment state", async () => {
    mocks.settleWebhook.mockResolvedValue({ handled: false, reason: "PAYMENT_REFERENCE_NOT_FOUND" });

    const response = await POST(createRequest());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      received: true,
      handled: false,
      reason: "PAYMENT_REFERENCE_NOT_FOUND",
    });
  });
});
