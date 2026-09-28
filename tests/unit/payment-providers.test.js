import { describe, expect, it } from "vitest";
import { ENABLED_PAYMENT_PROVIDERS, isPaymentProviderEnabled } from "@/lib/paymentProviders";

describe("temporary payment provider availability", () => {
  it("keeps Pesapal enabled and M-Pesa and PayHero disabled", () => {
    expect(ENABLED_PAYMENT_PROVIDERS).toEqual(["PESAPAL"]);
    expect(isPaymentProviderEnabled("pesapal")).toBe(true);
    expect(isPaymentProviderEnabled("MPESA")).toBe(false);
    expect(isPaymentProviderEnabled("PAYHERO")).toBe(false);
  });
});