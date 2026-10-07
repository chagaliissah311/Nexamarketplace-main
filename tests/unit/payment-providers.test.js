import { describe, expect, it } from "vitest";
import { ENABLED_PAYMENT_PROVIDERS, isPaymentProviderEnabled } from "@/lib/paymentProviders";

describe("temporary payment provider availability", () => {
  it("keeps checkout disabled for all providers", () => {
    expect(ENABLED_PAYMENT_PROVIDERS).toEqual([]);
    for (const provider of ["MPESA", "PAYHERO", "RETIRED_GATEWAY", "", "unknown"]) {
      expect(isPaymentProviderEnabled(provider)).toBe(false);
    }
  });
});
