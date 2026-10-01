// @vitest-environment node
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { centsToKesString, transferCallbackToken, verifyTransferCallbackToken, submitFundraisingB2c, queryFundraisingB2c } from "@/lib/fundraisingTransfers";
beforeEach(() => {
  for (const [key, value] of Object.entries({ MPESA_ENVIRONMENT: "sandbox", MPESA_CONSUMER_KEY: "test", MPESA_CONSUMER_SECRET: "test",
    MPESA_B2C_INITIATOR: "test", MPESA_B2C_SECURITY_CREDENTIAL: "test", MPESA_B2C_SHORTCODE: "600000",
    FUNDRAISING_TRANSFER_CALLBACK_ORIGIN: "https://example.test", FUNDRAISING_TRANSFER_CALLBACK_SECRET: "test-secret-used-only-for-unit-tests" })) vi.stubEnv(key, value);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
describe("outgoing transfer provider adapter", () => {
  it("formats money without floating-point rounding", () => {
    expect(centsToKesString(12345n)).toBe("123.45");
    expect(centsToKesString(100n)).toBe("1.00");
    expect(() => centsToKesString(0n)).toThrow();
  });
  it("binds callback authorization to both transfer and callback purpose", () => {
    const token = transferCallbackToken("transfer-1");
    expect(verifyTransferCallbackToken("transfer-1", token)).toBe(true);
    expect(verifyTransferCallbackToken("transfer-2", token)).toBe(false);
    expect(verifyTransferCallbackToken("transfer-1", token, "status")).toBe(false);
    expect(verifyTransferCallbackToken("transfer-1", "")).toBe(false);
  });
  it("uses a stable B2C reference and a distinct status query endpoint", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(Response.json({ access_token: "token" }))
      .mockResolvedValueOnce(Response.json({ ResponseCode: "0", ConversationID: "conversation" }))
      .mockResolvedValueOnce(Response.json({ access_token: "token" }))
      .mockResolvedValueOnce(Response.json({ ResponseCode: "0", ConversationID: "query" }));
    vi.stubGlobal("fetch", fetch);
    await submitFundraisingB2c({ id: "stable-id", phone: "254712345678", amountCents: 10000n });
    const sent = JSON.parse(fetch.mock.calls[1][1].body);
    expect(sent).toMatchObject({ OriginatorConversationID: "stable-id", Amount: "100.00", PartyB: "254712345678" });
    expect(sent.ResultURL).toContain("token=");
    await queryFundraisingB2c("stable-id");
    expect(fetch.mock.calls[3][0]).toContain("transactionstatus/v1/query");
    expect(JSON.parse(fetch.mock.calls[3][1].body).OriginalConversationID).toBe("stable-id");
  });
});
