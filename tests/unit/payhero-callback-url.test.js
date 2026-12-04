import { afterEach, describe, expect, it, vi } from "vitest";
import { initiatePayHeroPayment } from "@/lib/payhero";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("PayHero initiate callback URL mapping", () => {
  it("sends the physical-ticket callback URL as callback_url", async () => {
    vi.stubEnv("PAYHERO_CHANNEL_ID", "123");
    vi.stubEnv("PAYHERO_BASIC_AUTH_TOKEN", "test-token");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, reference: "provider-ref-1" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await initiatePayHeroPayment({
      amount: 300,
      phone: "254709099876",
      reference: "attempt-1",
      callbackUrl: "https://example.test/api/physical-tickets/payhero/callback",
    });

    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
      external_reference: "attempt-1",
      callback_url: "https://example.test/api/physical-tickets/payhero/callback",
    });
  });
});
