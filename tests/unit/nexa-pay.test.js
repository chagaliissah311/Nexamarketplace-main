import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getNexaPayPaymentStatus, initiateNexaPayStkPush, normalizeNexaPayPhone, verifyNexaPayWebhookSignature } from "@/lib/nexaPay";

describe("Nexus Pay client", () => {
  beforeEach(() => {
    vi.stubEnv("NEXA_PAY_SECRET_KEY", "test-secret");
    vi.stubEnv("NEXA_PAY_API_URL", "");
    vi.stubEnv("NEXA_PAY_STATUS_API_URL", "");
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("normalizes valid Kenyan phone numbers and rejects invalid ones", () => {
    expect(normalizeNexaPayPhone("0712345678")).toBe("254712345678");
    expect(normalizeNexaPayPhone("+254712345678")).toBe("254712345678");
    expect(() => normalizeNexaPayPhone("123")).toThrow("valid Kenyan M-Pesa");
  });

  it("starts STK Push using the server-side API key and returns the checkout request ID", async () => {
    fetch.mockResolvedValue(new Response(JSON.stringify({ checkoutRequestId: "ws_CO_test" }), { status: 200 }));

    await expect(initiateNexaPayStkPush({
      amount: 125,
      phone: "0712345678",
      accountReference: "NEXA-order-1",
      transactionDesc: "Order payment",
    })).resolves.toEqual({ checkoutRequestId: "ws_CO_test", phone: "254712345678" });

    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe("https://makamescopay.com/api/payments/stkpush");
    expect(options.headers["X-API-Key"]).toBe("test-secret");
    expect(JSON.parse(options.body)).toEqual({
      phoneNumber: "254712345678",
      amount: 125,
      accountReference: "NEXA-order-1",
      transactionDesc: "Order payment",
    });
  });

  it("requires a checkout request ID and marks provider rejections as safe to retry", async () => {
    fetch.mockResolvedValue(new Response(JSON.stringify({ message: "Invalid request" }), { status: 400 }));
    await expect(initiateNexaPayStkPush({
      amount: 100,
      phone: "254712345678",
      accountReference: "NEXA-order-1",
    })).rejects.toMatchObject({ paymentRejected: true });

    fetch.mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 200 }));
    await expect(initiateNexaPayStkPush({
      amount: 100,
      phone: "254712345678",
      accountReference: "NEXA-order-1",
    })).rejects.toThrow("could not start the payment");
  });

  it("retrieves a payment status using the server-side API key", async () => {
    fetch.mockResolvedValue(new Response(JSON.stringify({
      status: "completed",
      mpesaReceiptNumber: "QWE123",
    }), { status: 200 }));

    await expect(getNexaPayPaymentStatus("ws_CO_status_1")).resolves.toEqual({
      status: "completed",
      mpesaReceiptNumber: "QWE123",
    });

    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe("https://makamescopay.com/api/payments/status/ws_CO_status_1");
    expect(options.headers["X-API-Key"]).toBe("test-secret");
  });

  it("rejects malformed status responses and provider errors", async () => {
    fetch.mockResolvedValue(new Response(JSON.stringify({ result: "completed" }), { status: 200 }));
    await expect(getNexaPayPaymentStatus("ws_CO_status_1")).rejects.toThrow("invalid payment status");

    fetch.mockResolvedValue(new Response("{}", { status: 404 }));
    await expect(getNexaPayPaymentStatus("ws_CO_status_1")).rejects.toMatchObject({ status: 404 });
  });

  it("verifies the documented HMAC-SHA256 webhook signature", () => {
    const payload = { event: "payment.completed", data: { checkoutRequestId: "ws_CO_test" } };
    const signature = `sha256=${createHmac("sha256", "webhook-secret").update(JSON.stringify(payload)).digest("hex")}`;
    expect(verifyNexaPayWebhookSignature(payload, signature, "webhook-secret")).toBe(true);
    expect(verifyNexaPayWebhookSignature(payload, signature, "wrong-secret")).toBe(false);
    expect(verifyNexaPayWebhookSignature(payload, "invalid", "webhook-secret")).toBe(false);
  });
});
