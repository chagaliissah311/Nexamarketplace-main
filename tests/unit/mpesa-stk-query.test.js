import { afterEach, describe, expect, it, vi } from "vitest";
import { verifyStkPayment } from "@/lib/mpesaStkQuery";

describe("M-Pesa STK provider query", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("returns the amount from the verified provider query", async () => {
    vi.stubEnv("MPESA_SHORTCODE", "123456");
    vi.stubEnv("MPESA_PASSKEY", "passkey");
    vi.stubEnv("MPESA_CONSUMER_KEY", "consumer");
    vi.stubEnv("MPESA_CONSUMER_SECRET", "secret");
    vi.stubEnv("MPESA_ENVIRONMENT", "sandbox");
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ access_token: "token" }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ CheckoutRequestID: "checkout-1", ResultCode: "0", Amount: "210.00" }) });
    vi.stubGlobal("fetch", fetchMock);
    await expect(verifyStkPayment("checkout-1")).resolves.toMatchObject({ verified: true, status: "PAID", amount: 210 });
  });
});
