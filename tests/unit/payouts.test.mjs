import { describe, expect, it } from "vitest";
import { normalizePayoutPhone, reviewWithdrawal } from "../../modules/payouts/payouts.service.js";

describe("payout policy", () => {
  it("normalizes payout phone formatting", () => {
    expect(normalizePayoutPhone("254 712-345-678")).toBe("254712345678");
  });

  it("rejects unsupported actions before accessing persistence", async () => {
    await expect(reviewWithdrawal("wd_1", "DELETE")).rejects.toThrow("INVALID_WITHDRAWAL_ACTION");
  });

  it("rejects negative fees before accessing persistence", async () => {
    await expect(reviewWithdrawal("wd_1", "APPROVE", { fee: -1 })).rejects.toThrow("INVALID_PAYOUT_FEE");
  });
});
