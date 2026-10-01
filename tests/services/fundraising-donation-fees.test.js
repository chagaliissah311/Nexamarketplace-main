import { describe, expect, it } from "vitest";
import { calculateFundraisingDonationFees } from "@/modules/fundraising/donation-fees.shared.js";

const config = {
  platformFeeBps: 500,
  mpesa: { providerFeeBps: 250, providerFixedFeeCents: 25 },
  pesapal: { providerFeeBps: 300, providerFixedFeeCents: 40 },
};

describe("fundraising donation fee quotes", () => {
  it("deducts configured fees from beneficiary proceeds when fees are not covered", () => {
    expect(calculateFundraisingDonationFees({ amountCents: 10_000, paymentProvider: "mpesa", config })).toEqual({
      amountCents: 10_000,
      chargeAmountCents: 10_000,
      platformFeeCents: 500,
      providerFeeCents: 275,
      beneficiaryAmountCents: 9_225,
      coverFees: false,
    });
  });

  it("adds configured fees to the charge so the beneficiary receives the full gift", () => {
    expect(calculateFundraisingDonationFees({ amountCents: 10_000, paymentProvider: "mpesa", coverFees: true, config })).toEqual({
      amountCents: 10_000,
      chargeAmountCents: 10_795,
      platformFeeCents: 500,
      providerFeeCents: 295,
      beneficiaryAmountCents: 10_000,
      coverFees: true,
    });
  });

  it("rejects non-safe gift totals", () => {
    expect(() => calculateFundraisingDonationFees({ amountCents: Number.MAX_SAFE_INTEGER, paymentProvider: "pesapal", coverFees: true, config: { ...config, platformFeeBps: 10_000 } })).toThrow("INVALID_DONATION_FEE_TOTAL");
  });
});