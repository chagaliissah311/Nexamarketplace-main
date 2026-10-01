// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { getFundraisingRefundAmount } from "../../modules/fundraising/refund-policy.js";
afterEach(() => vi.unstubAllEnvs());
const donation = { amountCents: 10000n, chargeAmountCents: 10300n, beneficiaryAmountCents: 9700n };
describe("explicit refund money policy", () => {
  it("never guesses the amount policy", () => {
    vi.stubEnv("FUNDRAISING_REFUND_POLICY", "");
    expect(() => getFundraisingRefundAmount(donation)).toThrow("REFUND_POLICY_NOT_CONFIGURED");
  });
  it("requires external funding for fee shortfalls", () => {
    vi.stubEnv("FUNDRAISING_REFUND_POLICY", "full_charge");
    vi.stubEnv("FUNDRAISING_REFUND_FEE_SOURCE", "");
    expect(() => getFundraisingRefundAmount(donation)).toThrow("REFUND_FEE_FUNDING_NOT_CONFIGURED");
  });
  it.each([["full_charge", 10300n], ["donation_only", 10000n]])("uses %s exactly in integer cents", (policy, expected) => {
    vi.stubEnv("FUNDRAISING_REFUND_POLICY", policy);
    vi.stubEnv("FUNDRAISING_REFUND_FEE_SOURCE", "platform");
    expect(getFundraisingRefundAmount(donation)).toBe(expected);
  });
});
