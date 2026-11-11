import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAvailablePaymentProviders, isPaymentProviderEnabled } from "@/lib/paymentProviderAvailability";

describe("payment provider availability", () => {
  beforeEach(() => {
    for (const key of [
      "PAYHERO_BASIC_AUTH_TOKEN",
      "BASIC_AUTH_TOKEN",
      "PAYHERO_API_USERNAME",
      "PAYHERO_API_PASSWORD",
      "API_USERNAME",
      "API_PASSWORD",
      "PAYHERO_CHANNEL_ID",
      "PAYMENT_CHANNEL_ID",
      "MPESA_SHORTCODE",
      "MPESA_PASSKEY",
      "MPESA_CONSUMER_KEY",
      "MPESA_CONSUMER_SECRET",
    ]) vi.stubEnv(key, "");
  });

  afterEach(() => vi.unstubAllEnvs());

  it("hides providers without server-side credentials", () => {
    expect(getAvailablePaymentProviders()).toEqual([]);
    expect(isPaymentProviderEnabled("PAYHERO")).toBe(false);
    expect(isPaymentProviderEnabled("MPESA")).toBe(false);
  });

  it("does not treat example placeholders as active credentials", () => {
    expect(getAvailablePaymentProviders({
      PAYHERO_API_USERNAME: "your_payhero_api_username",
      PAYHERO_API_PASSWORD: "your_payhero_api_password",
      PAYHERO_CHANNEL_ID: "123",
    })).toEqual([]);
  });

  it("enables PayHero only when its API credentials and channel are configured", () => {
    vi.stubEnv("PAYHERO_API_USERNAME", "test-user");
    vi.stubEnv("PAYHERO_API_PASSWORD", "test-password");
    vi.stubEnv("PAYHERO_CHANNEL_ID", "123");

    expect(getAvailablePaymentProviders()).toEqual(["PAYHERO"]);
    expect(isPaymentProviderEnabled("PAYHERO")).toBe(true);
  });

  it("enables direct M-Pesa routes only when Safaricom credentials are configured", () => {
    vi.stubEnv("MPESA_SHORTCODE", "123");
    vi.stubEnv("MPESA_PASSKEY", "test-passkey");
    vi.stubEnv("MPESA_CONSUMER_KEY", "test-consumer-key");
    vi.stubEnv("MPESA_CONSUMER_SECRET", "test-consumer-secret");

    expect(getAvailablePaymentProviders()).toEqual([]);
    expect(isPaymentProviderEnabled("MPESA")).toBe(true);
    expect(isPaymentProviderEnabled("PESAPAL")).toBe(false);
  });
});