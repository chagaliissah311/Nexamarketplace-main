import { afterEach, describe, expect, it, vi } from "vitest";

describe("sms provider fallback", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("returns a development code when no real SMS provider is configured", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SMS_PROVIDER", "");
    vi.stubEnv("AT_USERNAME", "");
    vi.stubEnv("AT_API_KEY", "");
    vi.stubEnv("TWILIO_ACCOUNT_SID", "");
    vi.stubEnv("TWILIO_AUTH_TOKEN", "");
    vi.stubEnv("TWILIO_FROM", "");

    const { sendSmsMessage } = await import("@/lib/smsProvider.js");

    await expect(sendSmsMessage({
      to: "+254712345678",
      message: "Your NexaAfriqa verification code is 654321. It expires in 10 minutes.",
    })).resolves.toMatchObject({
      sent: true,
      provider: "dev-stub",
      debugCode: "654321",
    });
  });

  it("returns an on-screen code in production only when explicitly selected", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SMS_PROVIDER", "onscreen");

    const { sendSmsMessage } = await import("@/lib/smsProvider.js");

    await expect(sendSmsMessage({
      to: "+254712345678",
      message: "Your NexaAfriqa verification code is 654321. It expires in 10 minutes.",
    })).resolves.toMatchObject({
      sent: true,
      provider: "onscreen",
      debugCode: "654321",
    });
  });
});
