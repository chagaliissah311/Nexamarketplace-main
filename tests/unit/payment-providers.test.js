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
      "NEXA_PAY_SECRET_KEY",
      "NEXA_PAY_WEBHOOK_SECRET",
    ]) vi.stubEnv(key, "");
  });

  afterEach(() => vi.unstubAllEnvs());

  it("hides providers without server-side credentials", () => {
    expect(getAvailablePaymentProviders()).toEqual([]);
    expect(isPaymentProviderEnabled("PAYHERO")).toBe(false);
    expect(isPaymentProviderEnabled("NEXAPAY")).toBe(false);
  });

  it("does not treat example placeholders as active credentials", () => {
    expect(getAvailablePaymentProviders({
      PAYHERO_API_USERNAME: "your_payhero_api_username",
      PAYHERO_API_PASSWORD: "your_payhero_api_password",
      PAYHERO_CHANNEL_ID: "123",
      NEXA_PAY_SECRET_KEY: "your_nexus_pay_secret_key",
      NEXA_PAY_WEBHOOK_SECRET: "your_nexus_pay_webhook_secret",
    })).toEqual([]);
  });

  it("enables PayHero only when its API credentials and channel are configured", () => {
    vi.stubEnv("PAYHERO_API_USERNAME", "test-user");
    vi.stubEnv("PAYHERO_API_PASSWORD", "test-password");
    vi.stubEnv("PAYHERO_CHANNEL_ID", "123");

    expect(getAvailablePaymentProviders()).toEqual(["PAYHERO"]);
    expect(isPaymentProviderEnabled("PAYHERO")).toBe(true);
    expect(isPaymentProviderEnabled("NEXAPAY")).toBe(false);
  });

  it("enables Nexus Pay for M-Pesa checkout and supports both providers together", () => {
    vi.stubEnv("PAYHERO_BASIC_AUTH_TOKEN", "test-token");
    vi.stubEnv("PAYHERO_CHANNEL_ID", "123");
    vi.stubEnv("NEXA_PAY_SECRET_KEY", "test-secret");
    vi.stubEnv("NEXA_PAY_WEBHOOK_SECRET", "test-webhook-secret");

    expect(getAvailablePaymentProviders()).toEqual(["NEXAPAY", "PAYHERO"]);
    expect(isPaymentProviderEnabled("NEXAPAY")).toBe(true);
    expect(isPaymentProviderEnabled("MPESA")).toBe(true);
    expect(isPaymentProviderEnabled("PESAPAL")).toBe(false);
  });
});